/**
 * El cuaderno de pruebas: sólo en los hoteles con `test`.
 *
 * Mientras se prueba el recorrido en la calle, apunta lo que pasa (por dónde se
 * va, qué se pregunta, qué se contesta) y las notas de quien lo prueba, cada
 * una con su hora y su sitio. Se queda en el teléfono: sólo sale de él si esa
 * persona lo copia y lo manda.
 */
const KEY = 'tour:diary';
const MAX = 1500;

export interface Entry {
  t: number;
  kind: string;
  text: string;
}

export function readDiary(): Entry[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Entry[]; } catch { return []; }
}

export function addEntry(kind: string, text: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([...readDiary(), { t: Date.now(), kind, text }].slice(-MAX))); } catch { /* lleno o en privado */ }
}

export function clearDiary(): void {
  try { localStorage.removeItem(KEY); } catch { /* en privado */ }
}

/** Todo en texto, para pegarlo en un mensaje: primero las notas, luego la traza. */
export function diaryText(entries: readonly Entry[], header: string): string {
  const line = (e: Entry): string => `${new Date(e.t).toLocaleString('sv-SE').slice(5)}  ${e.kind}: ${e.text}`;
  const notes = entries.filter((e) => e.kind === 'NOTE');
  return [header, '', `NOTES (${notes.length})`, ...notes.map(line), '', 'LOG', ...entries.map(line)].join('\n');
}
