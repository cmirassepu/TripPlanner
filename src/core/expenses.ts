/**
 * Lo gastado en el viaje. Se apunta desde el conversor: la cantidad en la
 * moneda del viaje, lo que era en euros con el cambio de ese momento y un
 * concepto. Vive en el teléfono (IndexedDB, `meta`), como lo marcado en las
 * listas: cargar un archivo de viaje nuevo no lo borra, y no se comparte
 * entre teléfonos.
 */

export interface Expense {
  id: string;
  /** ISO `YYYY-MM-DD`: el día del gasto. */
  date: string;
  /** `HH:MM`. */
  time: string;
  /** El concepto: «Taxi», «Cena». Puede quedar vacío. */
  what: string;
  /** En la moneda del viaje. */
  local: number;
  /** En euros, con el cambio del momento: así el total no baila si el cambio se mueve. */
  home: number;
}

export interface ExpenseState {
  tripId: string;
  items: Expense[];
}

export interface ExpenseDay {
  date: string;
  /** Lo más reciente primero. */
  items: Expense[];
  local: number;
  home: number;
}

export const emptyExpenses = (tripId: string): ExpenseState => ({ tripId, items: [] });

/** Lo guardado, comprobado: lo que no tenga forma de gasto se descarta. */
export function normalizeExpenses(tripId: string, raw: unknown): ExpenseState {
  const items = (raw as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) return emptyExpenses(tripId);
  const ok = items.filter(
    (e): e is Expense =>
      !!e &&
      typeof e.id === 'string' &&
      typeof e.date === 'string' &&
      typeof e.time === 'string' &&
      typeof e.what === 'string' &&
      Number.isFinite(e.local) &&
      Number.isFinite(e.home),
  );
  return { tripId, items: ok };
}

export function addExpense(state: ExpenseState, expense: Expense): ExpenseState {
  if (!(expense.local > 0)) return state;
  return { ...state, items: [...state.items, { ...expense, what: expense.what.trim() }] };
}

export function removeExpense(state: ExpenseState, id: string): ExpenseState {
  return { ...state, items: state.items.filter((e) => e.id !== id) };
}

export function totals(items: Expense[]): { local: number; home: number } {
  return items.reduce((t, e) => ({ local: t.local + e.local, home: t.home + e.home }), { local: 0, home: 0 });
}

/** Los gastos por día, el más reciente arriba, cada uno con su total. */
export function expenseDays(items: Expense[]): ExpenseDay[] {
  const byDate = new Map<string, Expense[]>();
  for (const e of items) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  return [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => {
      // Orden estable: a igual hora, el apuntado después va antes.
      const sorted = list.map((e, i) => ({ e, i })).sort((x, y) => y.e.time.localeCompare(x.e.time) || y.i - x.i).map((x) => x.e);
      return { date, items: sorted, ...totals(list) };
    });
}
