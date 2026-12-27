/**
 * El reloj del recorrido: qué hora toca en cada parada y si se va con retraso.
 *
 * No hay fechas: todo cuelga de `startedAt`. El reloj solo no sabe dónde está
 * la persona, así que se le pregunta cuando hay motivo (ver `question`): nunca
 * tiene que acordarse de marcar nada. Con eso, el retraso es una sola cuenta: a qué hora se
 * acabaría de seguir así, menos la hora a la que se dijo que se acabaría.
 *
 * Todo en milisegundos; los minutos del archivo se convierten aquí.
 */
import type { Option, Step, Tour } from './model.ts';

const MIN = 60_000;
/** Pasado este tiempo, un recorrido a medias se olvida. */
const STALE = 18 * 60 * MIN;
/** Menos de esto, en cualquier sentido, es ir a la hora. */
export const TOLERANCE = 5 * MIN;
/** A partir de aquí se propone saltarse algo. */
const WORTH_SKIPPING = 10 * MIN;

export interface Run {
  hours: number;
  startedAt: number;
  skipped: string[];
  log: Record<string, { arrive: number; leave?: number }>;
  /** El orden real, si no ha seguido el del plan. */
  order?: string[];
  /** El estado anterior al último toque, para deshacerlo. */
  undo?: Pick<Run, 'skipped' | 'log' | 'order'>;
}

export interface Row {
  step: Step;
  state: 'past' | 'here' | 'next' | 'later' | 'skipped';
  walk: number;
  /** Cuándo se llega si se anda a paso normal, aunque ya haya pasado. */
  due: number;
  arrive: number;
  leave: number;
}

export interface Progress {
  rows: Row[];
  current: Row | null;
  /** La parada a la que se va; con `current`, la que viene después. */
  next: Row | null;
  end: number;
  plannedEnd: number;
  /** Positivo, con retraso; negativo, con adelanto. */
  delay: number;
  done: boolean;
}

export const optionOf = (tour: Tour, hours: number): Option =>
  tour.options.find((o) => o.hours === hours) ?? tour.options[0];

/** Los pasos, en el orden en que de verdad se están haciendo. */
function stepsOf(tour: Tour, run: Run): Step[] {
  const { steps } = optionOf(tour, run.hours);
  return run.order ? run.order.flatMap((id) => steps.find((s) => s.stop === id) ?? []) : steps;
}

export const newRun = (hours: number, now: number): Run => ({ hours, startedAt: now, skipped: [], log: {} });

function walkBetween(tour: Tour, from: string | null, to: string, fromHotel: number): number {
  return from === null ? fromHotel : (tour.walks[from]?.[to] ?? 0);
}

function plannedLength(tour: Tour, option: Option, fromHotel: number): number {
  let prev: string | null = null;
  let total = 0;
  for (const s of option.steps) {
    total += walkBetween(tour, prev, s.stop, fromHotel) + s.stay;
    prev = s.stop;
  }
  return total * MIN;
}

export function progress(tour: Tour, run: Run, fromHotel: number, now: number): Progress {
  const option = optionOf(tour, run.hours);
  const rows: Row[] = [];
  let prev: string | null = null;
  let t = run.startedAt;
  let current: Row | null = null;
  let next: Row | null = null;

  for (const step of stepsOf(tour, run)) {
    const walk = walkBetween(tour, prev, step.stop, fromHotel);
    const due = t + walk * MIN;
    if (run.skipped.includes(step.stop)) {
      rows.push({ step, state: 'skipped', walk, due, arrive: t, leave: t });
      continue;
    }
    const log = run.log[step.stop];
    let row: Row;
    if (log?.leave !== undefined) {
      row = { step, state: 'past', walk, due, arrive: log.arrive, leave: log.leave };
    } else if (log) {
      row = { step, state: 'here', walk, due, arrive: log.arrive, leave: Math.max(now, log.arrive + step.stay * MIN) };
      current = row;
    } else {
      // Si va andando y ya debería haber llegado, llegará como pronto ahora.
      const arrive = next || current ? due : Math.max(now, due);
      row = { step, state: next ? 'later' : 'next', walk, due, arrive, leave: arrive + step.stay * MIN };
      next ??= row;
    }
    rows.push(row);
    prev = step.stop;
    t = row.leave;
  }

  const plannedEnd = run.startedAt + plannedLength(tour, option, fromHotel);
  return { rows, current, next, end: t, plannedEnd, delay: t - plannedEnd, done: !current && !next };
}

const change = (run: Run, part: Partial<Pick<Run, 'skipped' | 'log' | 'order'>>): Run => ({
  ...run,
  ...part,
  undo: { skipped: run.skipped, log: run.log, order: run.order },
});

/** Cierra la parada en la que se estaba, si la hay. */
function closed(run: Run, now: number): Run['log'] {
  return Object.fromEntries(Object.entries(run.log).map(([id, l]) => [id, l.leave === undefined ? { ...l, leave: now } : l]));
}

/**
 * Está en una parada. Si seguía abierta otra, salió de ella lo que se tarda en
 * venir andando. Si no era la que tocaba, el plan se reordena: las que se ha
 * dejado siguen pendientes.
 */
export function arrive(tour: Tour, run: Run, id: string, now: number): Run {
  const steps = stepsOf(tour, run).map((s) => s.stop);
  if (run.log[id] || !steps.includes(id)) return run;
  const open = Object.keys(run.log).find((k) => run.log[k].leave === undefined);
  const left = open ? Math.max(run.log[open].arrive, now - walkBetween(tour, open, id, 0) * MIN) : now;
  const been = steps.filter((s) => run.log[s]);
  return change(run, {
    skipped: run.skipped.filter((s) => s !== id),
    log: { ...closed(run, left), [id]: { arrive: now } },
    order: [...been, id, ...steps.filter((s) => s !== id && !run.log[s])],
  });
}

export const leave = (run: Run, now: number): Run => change(run, { log: closed(run, now) });

export const skip = (run: Run, id: string): Run =>
  run.log[id] || run.skipped.includes(id) ? run : change(run, { skipped: [...run.skipped, id] });

export const restore = (run: Run, id: string): Run => change(run, { skipped: run.skipped.filter((s) => s !== id) });

export const undo = (run: Run): Run =>
  run.undo ? { hours: run.hours, startedAt: run.startedAt, ...run.undo } : run;

/** Pasado esto de la hora de llegada sin saber nada, se pregunta. */
const OVERDUE = 3 * MIN;

export interface Question {
  stop: string;
  why: 'gps' | 'time';
}

/**
 * Lo que hay que preguntar ahora, si hay algo.
 *
 * `near` es la parada junto a la que lo sitúa el GPS. Si se sabe dónde está
 * (`tracking`) y no es ahí, la hora no pregunta: de verdad no ha llegado.
 */
export function question(
  p: Progress,
  now: number,
  seen: { near: string | null; tracking: boolean; snoozed: (id: string) => boolean },
): Question | null {
  const open = (r: Row) => r.state === 'next' || r.state === 'later';
  const row = p.rows.find((r) => r.step.stop === seen.near && open(r));
  if (row && !seen.snoozed(row.step.stop)) return { stop: row.step.stop, why: 'gps' };
  if (!p.current && p.next && !seen.tracking && now > p.next.due + OVERDUE && !seen.snoozed(p.next.step.stop)) {
    return { stop: p.next.step.stop, why: 'time' };
  }
  return null;
}

/** Con retraso, la parada prescindible que deja el final más cerca de la hora prometida. */
export function suggestSkip(tour: Tour, run: Run, fromHotel: number, now: number): { stop: string; saves: number } | null {
  const p = progress(tour, run, fromHotel, now);
  if (p.delay < WORTH_SKIPPING) return null;
  let best: { stop: string; saves: number } | null = null;
  let miss = p.delay;
  for (const r of p.rows) {
    if (!r.step.optional || (r.state !== 'next' && r.state !== 'later')) continue;
    const left = progress(tour, skip(run, r.step.stop), fromHotel, now).delay;
    if (Math.abs(left) < miss) {
      miss = Math.abs(left);
      best = { stop: r.step.stop, saves: p.delay - left };
    }
  }
  return best;
}

/** Lo guardado en el teléfono, o `null` si no vale o es de otro día. */
export function loadRun(tour: Tour, raw: string | null, now: number): Run | null {
  if (!raw) return null;
  try {
    const r = JSON.parse(raw) as Run;
    const ok = tour.options.some((o) => o.hours === r.hours) && Array.isArray(r.skipped) && !!r.log && typeof r.startedAt === 'number';
    return ok && now >= r.startedAt && now - r.startedAt < STALE ? r : null;
  } catch {
    return null;
  }
}
