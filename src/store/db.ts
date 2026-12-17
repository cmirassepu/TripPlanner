/**
 * Persistencia — IndexedDB (§3).
 *
 * Los datos van aquí y NO a la caché del service worker (§12.2): la caché es
 * para el armazón, que se puede volver a descargar, y esto es lo que no se
 * puede. El registro del usuario es el único dato irreemplazable del sistema.
 *
 * Envoltorio mínimo sobre IndexedDB en vez de una librería: son cuatro almacenes
 * y operaciones de clave-valor. El bundle se cachea entero y tiene que ser
 * pequeño (§3).
 */

import type { TripPayload, Envelope } from '../model/types.ts';
import type { Journal } from '../journal/types.ts';
import type { DocsPayload } from '../model/docs.ts';
import { normalizeChecks, type ChecklistState } from '../core/checklists.ts';
import { normalizeExpenses, type ExpenseState } from '../core/expenses.ts';
import { normalizeNotes, type NoteState } from '../core/notes.ts';

const DB_NAME = 'guia-viaje';
const DB_VERSION = 2;

/** Un almacén por tipo de dato, todos indexados por `tripId`. */
export const STORES = {
  plans: 'plans',
  journals: 'journals',
  history: 'history',
  docs: 'docs',
  meta: 'meta',
  audio: 'audio',
} as const;

export interface StoredPlan {
  tripId: string;
  plan: TripPayload;
  /** Última `version` aplicada. Decide si un archivo entrante se acepta (§4.1). */
  version: number;
  updated: string;
}

export interface StoredHistoryEntry {
  /** `${tripId}:${seq}` — el orden importa: el historial se reproduce en secuencia. */
  key: string;
  tripId: string;
  seq: number;
  file: Envelope<unknown>;
  applied: string;
  /** Plan anterior, para deshacer sin reproducir todo el historial (§9.3). */
  planBefore: TripPayload | null;
}

export interface StoredDocs {
  tripId: string;
  docs: DocsPayload;
}

export function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.plans)) {
        db.createObjectStore(STORES.plans, { keyPath: 'tripId' });
      }
      if (!db.objectStoreNames.contains(STORES.journals)) {
        db.createObjectStore(STORES.journals, { keyPath: 'tripId' });
      }
      if (!db.objectStoreNames.contains(STORES.history)) {
        const store = db.createObjectStore(STORES.history, { keyPath: 'key' });
        store.createIndex('byTrip', 'tripId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.docs)) {
        db.createObjectStore(STORES.docs, { keyPath: 'tripId' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
      // v2: la audioguía. Un registro por archivo, con el nombre como clave.
      if (!db.objectStoreNames.contains(STORES.audio)) {
        db.createObjectStore(STORES.audio, { keyPath: 'name' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

type StoreName = (typeof STORES)[keyof typeof STORES];

function tx<T>(
  db: IDBDatabase,
  store: StoreName,
  mode: IDBTransactionMode,
  run: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = run(transaction.objectStore(store));
    // Se resuelve al completarse la transacción, no la petición: una escritura
    // puede «tener éxito» y abortarse después por falta de espacio, y entonces
    // se diría «cargado» de algo que no se guardó.
    transaction.oncomplete = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error('Transacción abortada'));
  });
}

export const get = <T>(db: IDBDatabase, store: StoreName, key: IDBValidKey): Promise<T | undefined> =>
  tx<T | undefined>(db, store, 'readonly', (s) => s.get(key) as IDBRequest<T | undefined>);

export const put = <T>(db: IDBDatabase, store: StoreName, value: T): Promise<IDBValidKey> =>
  tx(db, store, 'readwrite', (s) => s.put(value as unknown as object));

export const all = <T>(db: IDBDatabase, store: StoreName): Promise<T[]> =>
  tx<T[]>(db, store, 'readonly', (s) => s.getAll() as IDBRequest<T[]>);

export const remove = (db: IDBDatabase, store: StoreName, key: IDBValidKey): Promise<undefined> =>
  tx<undefined>(db, store, 'readwrite', (s) => s.delete(key) as IDBRequest<undefined>);

/* ── Operaciones de dominio ──────────────────────────────────────────── */

export async function savePlan(
  db: IDBDatabase,
  tripId: string,
  plan: TripPayload,
  version: number,
): Promise<void> {
  const record: StoredPlan = { tripId, plan, version, updated: new Date().toISOString() };
  await put(db, STORES.plans, record);
}

export const loadPlan = (db: IDBDatabase, tripId: string) =>
  get<StoredPlan>(db, STORES.plans, tripId);

export const allPlans = (db: IDBDatabase) => all<StoredPlan>(db, STORES.plans);

/** El registro sólo lo escribe la app, nunca un archivo entrante (§2.5). */
export async function saveJournal(db: IDBDatabase, journal: Journal): Promise<void> {
  await put(db, STORES.journals, journal);
}

export const loadJournal = (db: IDBDatabase, tripId: string) =>
  get<Journal>(db, STORES.journals, tripId);

export async function appendHistory(
  db: IDBDatabase,
  entry: Omit<StoredHistoryEntry, 'key'>,
): Promise<void> {
  await put(db, STORES.history, { ...entry, key: `${entry.tripId}:${entry.seq}` });
}

export async function historyFor(db: IDBDatabase, tripId: string): Promise<StoredHistoryEntry[]> {
  const entries = await all<StoredHistoryEntry>(db, STORES.history);
  return entries.filter((e) => e.tripId === tripId).sort((a, b) => a.seq - b.seq);
}

export const saveDocs = (db: IDBDatabase, tripId: string, docs: DocsPayload) =>
  put(db, STORES.docs, { tripId, docs } satisfies StoredDocs);

export const loadDocs = (db: IDBDatabase, tripId: string) =>
  get<StoredDocs>(db, STORES.docs, tripId);

/* ── Listas para marcar ──────────────────────────────────────────────── */

/**
 * Lo marcado y lo añadido, un registro por viaje en `meta`. Va aparte del plan
 * para que cargar un archivo de viaje nuevo no borre lo ya marcado.
 */
const checksKey = (tripId: string) => `checklists:${tripId}`;

export async function loadChecks(db: IDBDatabase, tripId: string): Promise<ChecklistState> {
  const record = await get<{ key: string; state: ChecklistState }>(db, STORES.meta, checksKey(tripId));
  return normalizeChecks(tripId, record?.state);
}

export const saveChecks = (db: IDBDatabase, state: ChecklistState) =>
  put(db, STORES.meta, { key: checksKey(state.tripId), state });

/* ── Audioguía ───────────────────────────────────────────────────────── */

export interface StoredAudio {
  /** Nombre del archivo: es lo que el viaje cita en `audio[].file`. */
  name: string;
  blob: Blob;
}

export const saveAudio = (db: IDBDatabase, name: string, blob: Blob) =>
  put(db, STORES.audio, { name, blob } satisfies StoredAudio);

export const loadAudio = (db: IDBDatabase, name: string) => get<StoredAudio>(db, STORES.audio, name);

/** Sólo los nombres: leer los registros enteros traería cientos de megas a memoria. */
export const audioNames = (db: IDBDatabase): Promise<string[]> =>
  tx<IDBValidKey[]>(db, STORES.audio, 'readonly', (s) => s.getAllKeys()).then((keys) => keys.map(String));

export const clearAudio = (db: IDBDatabase): Promise<undefined> =>
  tx<undefined>(db, STORES.audio, 'readwrite', (s) => s.clear() as IDBRequest<undefined>);

/* ── Gastos ──────────────────────────────────────────────────────────── */

/** Lo gastado, un registro por viaje en `meta`, aparte del plan como lo marcado en las listas. */
const expensesKey = (tripId: string) => `expenses:${tripId}`;

export async function loadExpenses(db: IDBDatabase, tripId: string): Promise<ExpenseState> {
  const record = await get<{ key: string; state: ExpenseState }>(db, STORES.meta, expensesKey(tripId));
  return normalizeExpenses(tripId, record?.state);
}

export const saveExpenses = (db: IDBDatabase, state: ExpenseState) =>
  put(db, STORES.meta, { key: expensesKey(state.tripId), state });

/* ── Diario ──────────────────────────────────────────────────────────── */

/** Las notas del diario, un registro por viaje en `meta`, aparte del plan como los gastos. */
const notesKey = (tripId: string) => `notes:${tripId}`;

export async function loadNotes(db: IDBDatabase, tripId: string): Promise<NoteState> {
  const record = await get<{ key: string; state: NoteState }>(db, STORES.meta, notesKey(tripId));
  return normalizeNotes(tripId, record?.state);
}

export const saveNotes = (db: IDBDatabase, state: NoteState) =>
  put(db, STORES.meta, { key: notesKey(state.tripId), state });
