/**
 * Avisos lógicos — §10.2. Aquí está el valor real del validador: la estructura
 * la caza cualquiera, pero que el Teatro Romano cierre los domingos a las 14:00
 * y la llegada prevista sean las 16:20 sólo lo ve algo que sepa contar horas.
 */

import type { TripPayload, Day, Localized, Coords } from '../model/types.ts';
import { computeSchedule, anchorSemantic } from '../core/schedule.ts';
import { isOpenAt, whyClosed } from '../core/hours.ts';
import { checkSpeed, nearestNeighbour, STRAY_COORD_THRESHOLD } from '../core/geo.ts';
import { formatClock, parseClock } from '../core/time.ts';
import { issue, type Issue } from './issues.ts';

/** Umbral de día sobrecargado, en minutos (§10.2). */
const OVERLOADED_DAY = 9 * 60;

export function validatePlan(plan: TripPayload): Issue[] {
  const issues: Issue[] = [];

  for (const day of plan.days) {
    validateDay(plan, day, issues);
  }
  validatePlaces(plan, issues);
  validateAudio(plan, issues);
  validateChecklists(plan, issues);
  validateInsurance(plan, issues);
  validatePasses(plan, issues);
  validatePassports(plan, issues);

  return issues;
}

/**
 * Los pases con QR. Sin la imagen o con un enlace de red en vez de un `data:`
 * URI, el QR no saldría justo donde hace falta: en el control, sin cobertura.
 */
function validatePasses(plan: TripPayload, issues: Issue[]): void {
  if (plan.passes == null) return;
  if (!Array.isArray(plan.passes)) {
    issues.push(issue('E111', 'passes', 'tiene que ser una lista'));
    return;
  }
  const ids = new Set<string>();
  plan.passes.forEach((pass, i) => {
    const path = typeof pass?.id === 'string' && pass.id ? `passes.${pass.id}` : `passes[${i}]`;
    if (!pass?.id || pass.title == null || !pass.date) {
      issues.push(issue('E100', path, 'hacen falta id, title y date'));
      return;
    }
    if (ids.has(pass.id)) issues.push(issue('E104', path, `el pase "${pass.id}" está repetido`));
    ids.add(pass.id);
    checkLocalized(plan, pass.title, `${path}.title`, issues);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(pass.date)) {
      issues.push(issue('E111', `${path}.date`, `tiene que ser YYYY-MM-DD; llegó ${JSON.stringify(pass.date)}`));
    }
    if (!Array.isArray(pass.holders) || pass.holders.length === 0) {
      issues.push(issue('E100', `${path}.holders`, 'hace falta al menos un viajero'));
      return;
    }
    pass.holders.forEach((h, j) => {
      const hp = `${path}.holders[${j}]`;
      if (typeof h?.name !== 'string' || !h.name.trim()) issues.push(issue('E100', `${hp}.name`, 'falta el nombre'));
      if (typeof h?.code !== 'string' || !/^data:image\/(png|jpeg|gif|webp|svg\+xml)[;,]/.test(h.code)) {
        issues.push(issue('E111', `${hp}.code`, 'tiene que ser la imagen del QR como data:image/...'));
      }
    });
  });
}

/**
 * Las copias de los pasaportes. Como los pases, la imagen va dentro del
 * archivo: hace falta justo cuando no hay red. Un pasaporte que caduca antes
 * de volver es un error; uno que caduca en los seis meses siguientes, un
 * aviso, porque muchos países piden ese margen al entrar.
 */
function validatePassports(plan: TripPayload, issues: Issue[]): void {
  if (plan.passports == null) return;
  if (!Array.isArray(plan.passports)) {
    issues.push(issue('E111', 'passports', 'tiene que ser una lista'));
    return;
  }
  plan.passports.forEach((pp, i) => {
    const path = `passports[${i}]`;
    if (typeof pp?.name !== 'string' || !pp.name.trim()) issues.push(issue('E100', `${path}.name`, 'falta el nombre'));
    if (typeof pp?.image !== 'string' || !/^data:image\/(png|jpeg|webp)[;,]/.test(pp.image)) {
      issues.push(issue('E111', `${path}.image`, 'tiene que ser la imagen como data:image/...'));
    }
    if (pp?.expires != null) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(pp.expires)) {
        issues.push(issue('E111', `${path}.expires`, `tiene que ser YYYY-MM-DD; llegó ${JSON.stringify(pp.expires)}`));
      } else if (pp.expires <= plan.endDate) {
        issues.push(issue('E140', `${path}.expires`, `caduca el ${pp.expires}, antes de que acabe el viaje`));
      } else if (pp.expires < addMonths(plan.endDate, 6)) {
        issues.push(issue('W270', `${path}.expires`, `caduca el ${pp.expires}: menos de seis meses después del viaje`));
      }
    }
  });
}

function addMonths(iso: string, months: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

/**
 * Los seguros. Un teléfono sin prefijo internacional no se puede marcar desde
 * otro país, que es justo donde hará falta.
 */
function validateInsurance(plan: TripPayload, issues: Issue[]): void {
  if (plan.insurance == null) return;
  if (!Array.isArray(plan.insurance)) {
    issues.push(issue('E111', 'insurance', 'tiene que ser una lista'));
    return;
  }
  const ids = new Set<string>();
  plan.insurance.forEach((ins, i) => {
    const path = typeof ins?.id === 'string' && ins.id ? `insurance.${ins.id}` : `insurance[${i}]`;
    if (!ins?.id || ins.title == null) {
      issues.push(issue('E100', path, 'hacen falta id y title'));
      return;
    }
    if (ids.has(ins.id)) issues.push(issue('E104', path, `el seguro "${ins.id}" está repetido`));
    ids.add(ins.id);
    checkLocalized(plan, ins.title, `${path}.title`, issues);
    (ins.phones ?? []).forEach((ph, j) => {
      if (typeof ph?.number !== 'string' || !/^\+\d[\d ]{5,}$/.test(ph.number.trim())) {
        issues.push(
          issue('E111', `${path}.phones[${j}].number`, `tiene que empezar por + y el prefijo del país; llegó ${JSON.stringify(ph?.number)}`),
        );
      }
    });
  });
}

/**
 * Las listas para marcar. Las marcas del teléfono se guardan con el id de la
 * lista y el del elemento: uno repetido haría que marcar uno marcase dos.
 */
function validateChecklists(plan: TripPayload, issues: Issue[]): void {
  if (plan.checklists == null) return;
  if (!Array.isArray(plan.checklists)) {
    issues.push(issue('E111', 'checklists', 'tiene que ser una lista'));
    return;
  }
  const lists = new Set<string>();
  plan.checklists.forEach((list, i) => {
    const path = typeof list?.id === 'string' && list.id ? `checklists.${list.id}` : `checklists[${i}]`;
    if (!list?.id || typeof list.title !== 'string' || !list.title.trim() || !Array.isArray(list.sections)) {
      issues.push(issue('E100', path, 'hacen falta id, title y sections'));
      return;
    }
    if (lists.has(list.id)) issues.push(issue('E104', path, `la lista "${list.id}" está repetida`));
    lists.add(list.id);
    if (list.reset != null && list.reset !== 'stay') {
      issues.push(issue('E111', `${path}.reset`, `reset sólo puede ser "stay"; llegó ${JSON.stringify(list.reset)}`));
    }
    const items = new Set<string>();
    list.sections.forEach((section, s) => {
      if (!Array.isArray(section?.items)) {
        issues.push(issue('E100', `${path}.sections[${s}]`, 'falta items'));
        return;
      }
      section.items.forEach((item, j) => {
        if (!item?.id || typeof item.text !== 'string' || !item.text.trim()) {
          issues.push(issue('E100', `${path}.sections[${s}].items[${j}]`, 'cada elemento necesita id y text'));
          return;
        }
        if (items.has(item.id)) issues.push(issue('E104', `${path}.${item.id}`, `"${item.id}" está repetido en la lista`));
        items.add(item.id);
      });
    });
  });
}

function validateDay(plan: TripPayload, day: Day, issues: Issue[]): void {
  const schedule = computeSchedule(day);
  const base = `days.${day.id}`;

  if (day.stay && !plan.stays.some((s) => s.id === day.stay)) {
    issues.push(issue('E105', `${base}.stay`, `el stay "${day.stay}" no existe`));
  }

  // La sospecha de coordenadas se mide sobre la biblioteca entera, en
  // validatePlaces, no aquí.
  for (const stop of schedule.stops) {
    const w = stop.waypoint;
    const path = `${base}.waypoints.${w.id}`;
    const place = plan.places[w.place];

    if (!place) {
      issues.push(issue('E102', `${path}.place`, `el sitio "${w.place}" no existe en places`));
      continue;
    }

    // ── Cómo llegar ──
    if (w.getThere) {
      checkLocalized(plan, w.getThere.summary, `${path}.getThere.summary`, issues);
      if (!Array.isArray(w.getThere.steps) || !pickAny(w.getThere.summary)) {
        issues.push(issue('E100', `${path}.getThere`, `hacen falta summary y steps`));
      }
    }

    // ── Horarios ──
    const verdict = isOpenAt(place.hours, day.date, stop.arrive);
    if (verdict.state === 'unknown' && verdict.reason === 'no-hours') {
      issues.push(
        issue(
          'W214',
          path,
          `${place.name}: horario desconocido, no se puede comprobar la llegada de las ` +
            `${formatClock(stop.arrive)}`,
        ),
      );
    } else if (verdict.state === 'closed') {
      const reason = whyClosed(verdict.windows, stop.arrive);
      const windows = verdict.windows.map((r) => `${r[0]}–${r[1]}`).join(', ') || 'cerrado';
      issues.push(
        issue(
          'W211',
          path,
          reason === 'too-early'
            ? `${place.name}: llegada prevista ${formatClock(stop.arrive)}; no abre hasta ${windows}`
            : `${place.name}: llegada prevista ${formatClock(stop.arrive)}; cierra ${windows}`,
        ),
      );
    }

    // ── Anclas alcanzables ──
    if (w.anchor) {
      const t = parseClock(w.anchor.time);
      if (t === null) {
        issues.push(issue('E112', `${path}.anchor.time`, `hora inválida "${w.anchor.time}"`));
      } else {
        const semantic = anchorSemantic(w.anchor);
        const actual = semantic === 'departBy' ? stop.leave : stop.arrive;
        if (semantic !== 'notBefore' && actual > t) {
          issues.push(
            issue(
              'W212',
              `${path}.anchor`,
              `ancla inalcanzable: ${semantic === 'departBy' ? 'salida' : 'llegada'} prevista ` +
                `${formatClock(actual)} frente a ${w.anchor.time}` +
                `${w.anchor.hard ? ' (hard: perderla rompe el día)' : ''}. ` +
                `Faltan ${actual - t} min`,
            ),
          );
        }
      }
    }

    // ── Velocidad del tramo ──
    if (stop.index > 0) {
      const prev = schedule.stops[stop.index - 1];
      const from = plan.places[prev.waypoint.place]?.coords;
      if (from && place.coords) {
        const speed = checkSpeed(from, place.coords, w.travelFrom, w.travelMode ?? 'walking');
        if (speed?.implausible) {
          issues.push(
            issue(
              'W231',
              `${path}.travelFrom`,
              `${w.travelFrom} min para ${(speed.metres / 1000).toFixed(2)} km en modo ` +
                `${speed.mode} son ${speed.kmh === Infinity ? '∞' : speed.kmh.toFixed(1)} km/h, ` +
                `por encima del máximo plausible (${speed.limit} km/h)`,
            ),
          );
        }
      }
    }
  }

  // ── Día sobrecargado ──
  const load = schedule.end - schedule.startTime;
  if (load > OVERLOADED_DAY) {
    issues.push(
      issue(
        'W213',
        base,
        `${Math.floor(load / 60)} h ${load % 60} min de contenido entre ${day.startTime} y ` +
          `${formatClock(schedule.end)}. Por encima de las ${OVERLOADED_DAY / 60} h`,
      ),
    );
  }

  checkLocalized(plan, day.title, `${base}.title`, issues);
  checkLocalized(plan, day.intro, `${base}.intro`, issues);
}

function validatePlaces(plan: TripPayload, issues: Issue[]): void {
  // Se comprueba sobre la biblioteca entera, no día a día: una coordenada
  // alucinada está mal aunque su parada acabe de caerse del itinerario, y a la
  // siguiente reutilización del sitio vuelve a colarse.
  //
  // El criterio es el vecino más próximo, no la distancia al centro. Un viaje
  // Bangkok–Chiang Mai son dos grupos a 580 km y ninguno es sospechoso, porque
  // cada sitio tiene compañía cerca; sólo canta el que se queda solo.
  const located = Object.values(plan.places).filter(
    (p): p is typeof p & { coords: Coords } => Array.isArray(p.coords),
  );

  for (const place of located) {
    const others = located.filter((o) => o.id !== place.id).map((o) => o.coords);
    const nearest = nearestNeighbour(place.coords, others);
    if (nearest !== null && nearest > STRAY_COORD_THRESHOLD) {
      issues.push(
        issue(
          'W230',
          `places.${place.id}.coords`,
          `${place.name} está a ${Math.round(nearest / 1000)} km del sitio más cercano del ` +
            `viaje. Coordenadas sospechosas (${place.coords[0]}, ${place.coords[1]})`,
        ),
      );
    }
  }

  for (const [id, place] of Object.entries(plan.places)) {
    if (!place.coords) {
      issues.push(issue('W232', `places.${id}.coords`, `${place.name}: sin resolver`));
    }

    place.facts?.forEach((fact, i) => {
      const path = `places.${id}.facts[${i}]`;
      if (fact.confidence === 'verified' && !fact.source) {
        issues.push(
          issue('W240', path, `confidence "verified" sin campo source: no hay nada que comprobar`),
        );
      }
      checkLocalized(plan, fact.text, `${path}.text`, issues);
    });
    checkLocalized(plan, place.deep, `places.${id}.deep`, issues);
    checkLocalized(plan, place.story, `places.${id}.story`, issues);
  }
}

/** Un capítulo de audio que apunta a un día o a un sitio que no existe no saldría en ninguna pantalla. */
function validateAudio(plan: TripPayload, issues: Issue[]): void {
  const files = new Set<string>();
  (plan.audio ?? []).forEach((track, i) => {
    const path = `audio[${i}]`;
    if (!track.file || !track.title) issues.push(issue('E100', path, `hacen falta file y title`));
    if (files.has(track.file)) issues.push(issue('E104', `${path}.file`, `"${track.file}" está repetido`));
    files.add(track.file);
    if (track.day && !plan.days.some((d) => d.id === track.day)) {
      issues.push(issue('E103', `${path}.day`, `el día "${track.day}" no existe`));
    }
    if (track.place && !plan.places[track.place]) {
      issues.push(issue('E102', `${path}.place`, `el sitio "${track.place}" no existe en places`));
    }
  });
}

const pickAny = (value: Localized | null | undefined): boolean =>
  !!value && Object.values(value).some((v) => typeof v === 'string' && v.trim().length > 0);

/**
 * Falta traducción sólo si el campo dice algo en algún idioma. Un `deep` con
 * todo a `null` es un campo sin rellenar, no una traducción pendiente, y
 * mezclarlos llenaría el informe de ruido.
 */
function checkLocalized(
  plan: TripPayload,
  value: Localized | null | undefined,
  path: string,
  issues: Issue[],
): void {
  if (!value) return;
  const hasContent = Object.values(value).some((v) => typeof v === 'string' && v.trim().length > 0);
  if (!hasContent) return;

  const missing = plan.languages.filter((lang) => {
    const v = value[lang];
    return typeof v !== 'string' || v.trim().length === 0;
  });

  if (missing.length) {
    issues.push(issue('W250', path, `falta la traducción en ${missing.map((m) => `"${m}"`).join(', ')}`));
  }
}
