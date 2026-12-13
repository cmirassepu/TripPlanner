/**
 * Las listas para marcar. Lo que traen viene del archivo de viaje; lo marcado
 * y lo añadido a mano vive en el teléfono (`ChecklistState`). Todo lo de aquí
 * es puro: la app sólo aporta la fecha de hoy y guarda el estado.
 */

import type { TripPayload, Checklist, ChecklistItem, Stay } from '../model/types.ts';

/** Un elemento añadido desde la app. `section` es la posición de la sección en la lista. */
export interface AddedItem {
  id: string;
  text: string;
  section: number;
}

export interface ChecklistState {
  tripId: string;
  /** Las marcas, por `tickKey`. Sólo se guardan las marcadas. */
  ticks: Record<string, true>;
  /** Lo añadido a mano, por id de lista. */
  added: Record<string, AddedItem[]>;
}

export const emptyChecklistState = (tripId: string): ChecklistState => ({ tripId, ticks: {}, added: {} });

/** Las listas que enseña la app: las que no son sólo un registro. */
export const visibleLists = (plan: TripPayload): Checklist[] =>
  (plan.checklists ?? []).filter((l) => l.inApp !== false);

/**
 * El hotel del que se sale: el que se deja hoy; si hoy no se deja ninguno, el
 * que se ocupa; entre dos estancias, el siguiente; y después del viaje, el
 * último. Antes del viaje es el primero.
 */
export function checkoutStay(plan: TripPayload, todayIso: string): Stay | undefined {
  const stays = [...plan.stays].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
  return (
    stays.find((s) => s.to === todayIso) ??
    stays.find((s) => s.from <= todayIso && todayIso < s.to) ??
    stays.find((s) => s.from > todayIso) ??
    stays[stays.length - 1]
  );
}

/**
 * Para qué valen las marcas de una lista hoy. Las de la salida de hotel, para
 * ese hotel: en el siguiente la lista sale limpia sin tener que borrar nada.
 */
export function scopeOf(plan: TripPayload, list: Checklist, todayIso: string): string {
  return list.reset === 'stay' ? (checkoutStay(plan, todayIso)?.id ?? '-') : '-';
}

export const tickKey = (listId: string, scope: string, itemId: string): string => `${listId}/${scope}/${itemId}`;

export interface ShownItem extends ChecklistItem {
  /** Añadido desde la app: se puede quitar. */
  added: boolean;
}

export interface ShownSection {
  title: string | null;
  /** Posición en la lista, para añadir en ella. */
  index: number;
  items: ShownItem[];
}

/**
 * Las secciones tal como se ven: las del archivo con lo añadido al final de
 * cada una. Una lista sin secciones tiene una sin título, para poder añadir.
 * Lo añadido a una sección que el archivo nuevo ya no tiene va a la última.
 */
export function sectionsOf(list: Checklist, state: ChecklistState | null): ShownSection[] {
  const sections: ShownSection[] = (list.sections.length ? list.sections : [{ title: null, items: [] }]).map(
    (s, index) => ({
      title: s.title ?? null,
      index,
      items: s.items.map((item) => ({ ...item, added: false })),
    }),
  );
  for (const item of state?.added[list.id] ?? []) {
    const target = sections[Math.min(Math.max(item.section, 0), sections.length - 1)];
    target.items.push({ id: item.id, text: item.text, added: true });
  }
  return sections;
}

/** Cuántas hay marcadas de cuántas, para el índice de listas. */
export function progress(
  plan: TripPayload,
  list: Checklist,
  state: ChecklistState | null,
  todayIso: string,
): { done: number; total: number } {
  const scope = scopeOf(plan, list, todayIso);
  const items = sectionsOf(list, state).flatMap((s) => s.items);
  const done = items.filter((i) => state?.ticks[tickKey(list.id, scope, i.id)]).length;
  return { done, total: items.length };
}

/* ── Cambios: devuelven un estado nuevo, no tocan el que reciben ─────── */

export function toggle(state: ChecklistState, key: string): ChecklistState {
  const ticks = { ...state.ticks };
  if (ticks[key]) delete ticks[key];
  else ticks[key] = true;
  return { ...state, ticks };
}

export function addItem(state: ChecklistState, listId: string, section: number, text: string, id: string): ChecklistState {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (!clean) return state;
  const added = { ...state.added, [listId]: [...(state.added[listId] ?? []), { id, text: clean, section }] };
  return { ...state, added };
}

/** Quita un elemento añadido y sus marcas, en todos los hoteles. */
export function removeItem(state: ChecklistState, listId: string, itemId: string): ChecklistState {
  const added = { ...state.added, [listId]: (state.added[listId] ?? []).filter((i) => i.id !== itemId) };
  const ticks = Object.fromEntries(
    Object.entries(state.ticks).filter(([key]) => !(key.startsWith(`${listId}/`) && key.endsWith(`/${itemId}`))),
  ) as Record<string, true>;
  return { ...state, added, ticks };
}

/** Desmarca todo lo de una lista para el alcance de hoy. */
export function clearTicks(state: ChecklistState, listId: string, scope: string): ChecklistState {
  const prefix = `${listId}/${scope}/`;
  const ticks = Object.fromEntries(Object.entries(state.ticks).filter(([key]) => !key.startsWith(prefix))) as Record<
    string,
    true
  >;
  return { ...state, ticks };
}
