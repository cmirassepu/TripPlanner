/**
 * El diario: notas escritas (o dictadas con el teclado) durante el viaje.
 *
 * Viven en el teléfono (IndexedDB, `meta`), como los gastos y lo marcado en las
 * listas: cargar un archivo de viaje nuevo no las borra, y no se comparten
 * entre teléfonos. Una web app no puede escribir en iCloud por su cuenta, así
 * que la copia de seguridad es un archivo de texto que se guarda a mano desde
 * el menú de compartir de iOS («Guardar en Archivos» → iCloud Drive).
 *
 * No es el «registro» de `src/journal/` (marcar paradas): estas notas no tocan
 * el plan ni dicen nada de qué se visitó.
 */

import type { TripPayload, Day } from '../model/types.ts';
import { pick } from '../render/day.ts';

export interface JournalNote {
  id: string;
  /** El día del viaje desde cuya pantalla se escribió: es donde sale. */
  dayId: string;
  /** Cuándo se escribió, con el reloj del teléfono: `YYYY-MM-DD` y `HH:MM`. */
  date: string;
  time: string;
  /** La parada que tocaba según el reloj, si se escribió ese mismo día. */
  stop?: string;
  text: string;
  /** Cuándo se cambió por última vez, `YYYY-MM-DD HH:MM`, si se cambió. */
  edited?: string;
}

export interface NoteState {
  tripId: string;
  items: JournalNote[];
  /** La última copia guardada, `YYYY-MM-DD HH:MM`. */
  backedUp: string | null;
  /** Cambios (notas nuevas, editadas o borradas) desde esa copia. */
  unsaved: number;
}

export const emptyNotes = (tripId: string): NoteState => ({ tripId, items: [], backedUp: null, unsaved: 0 });

/** Lo guardado, comprobado: lo que no tenga forma de nota se descarta. */
export function normalizeNotes(tripId: string, raw: unknown): NoteState {
  const r = (raw ?? {}) as Partial<NoteState>;
  const items = Array.isArray(r.items)
    ? r.items.filter(
        (n): n is JournalNote =>
          !!n &&
          typeof n.id === 'string' &&
          typeof n.dayId === 'string' &&
          typeof n.date === 'string' &&
          typeof n.time === 'string' &&
          typeof n.text === 'string',
      )
    : [];
  return {
    tripId,
    items,
    backedUp: typeof r.backedUp === 'string' ? r.backedUp : null,
    unsaved: Number.isFinite(r.unsaved) ? Math.max(0, r.unsaved!) : items.length,
  };
}

/** Una nota en blanco no se apunta. */
export function addNote(state: NoteState, note: JournalNote): NoteState {
  const text = note.text.trim();
  if (!text) return state;
  return { ...state, items: [...state.items, { ...note, text }], unsaved: state.unsaved + 1 };
}

/** Cambiar el texto. Dejarla en blanco no la borra: para eso está la cruz. */
export function editNote(state: NoteState, id: string, text: string, stamp: string): NoteState {
  const clean = text.trim();
  const old = state.items.find((n) => n.id === id);
  if (!old || !clean || clean === old.text) return state;
  return {
    ...state,
    items: state.items.map((n) => (n.id === id ? { ...n, text: clean, edited: stamp } : n)),
    unsaved: state.unsaved + 1,
  };
}

export function removeNote(state: NoteState, id: string): NoteState {
  if (!state.items.some((n) => n.id === id)) return state;
  return { ...state, items: state.items.filter((n) => n.id !== id), unsaved: state.unsaved + 1 };
}

export function markBackedUp(state: NoteState, stamp: string): NoteState {
  return { ...state, backedUp: stamp, unsaved: 0 };
}

/** En orden de escritura: fecha, hora y, a igual minuto, la apuntada antes. */
const byWhen = (items: JournalNote[]) =>
  items
    .map((n, i) => ({ n, i }))
    .sort((a, b) => a.n.date.localeCompare(b.n.date) || a.n.time.localeCompare(b.n.time) || a.i - b.i)
    .map((x) => x.n);

export function notesOfDay(items: JournalNote[], dayId: string): JournalNote[] {
  return byWhen(items.filter((n) => n.dayId === dayId));
}

/* ── La copia de seguridad ───────────────────────────────────────────── */

/** «Sat 19 Dec». */
function shortDate(iso: string): string {
  return new Date(`${iso}T12:00:00Z`)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace(',', '');
}

/** El nombre del archivo: siempre el mismo, para que guardarlo otra vez sustituya al anterior. */
export function journalFileName(plan: TripPayload, tripId: string): string {
  const title = pick(plan.title, plan.primaryLanguage) ?? tripId;
  const safe = title.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Trip';
  return `${safe} - journal.txt`;
}

/**
 * Todo el diario como texto llano, por días del viaje y en orden de escritura.
 * Texto y no JSON: se lee tal cual en Archivos, en el Mac o en cualquier sitio.
 */
export function journalText(plan: TripPayload, tripId: string, items: JournalNote[], stamp: string): string {
  const lang = plan.primaryLanguage;
  const title = pick(plan.title, lang) ?? tripId;
  const out: string[] = [`${title} — journal`, `Saved ${stamp}`, ''];

  const section = (heading: string, day: Day | null, notes: JournalNote[]) => {
    out.push(heading, '');
    for (const n of notes) {
      const when = day && n.date === day.date ? n.time : `${shortDate(n.date)}, ${n.time}`;
      out.push(`${when}${n.stop ? ` · ${n.stop}` : ''}`);
      out.push(n.text);
      if (n.edited) out.push(`(edited ${n.edited})`);
      out.push('');
    }
  };

  plan.days.forEach((day, i) => {
    const notes = notesOfDay(items, day.id);
    if (!notes.length) return;
    const stay = plan.stays.find((s) => s.id === day.stay);
    const dayTitle = pick(day.title, lang);
    const head = [`Day ${i + 1}`, shortDate(day.date), stay?.area].filter(Boolean).join(' · ');
    section(`== ${head}${dayTitle ? ` — ${dayTitle}` : ''} ==`, day, notes);
  });

  // Las de días que ya no están en el plan (un archivo de viaje nuevo los
  // cambió): no se pierden, van al final.
  const known = new Set(plan.days.map((d) => d.id));
  const orphans = byWhen(items.filter((n) => !known.has(n.dayId)));
  if (orphans.length) section('== Other notes ==', null, orphans);

  if (!items.length) out.push('No notes yet.', '');
  return out.join('\n');
}
