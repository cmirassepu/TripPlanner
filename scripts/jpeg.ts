/**
 * Pasa una foto del archivo de viaje (`data:` en WebP, JPEG o PNG) a JPEG.
 *
 * Hace falta en dos sitios: los lectores de libros no siempre abren WebP, y
 * Chrome, al hacer un PDF, guarda un WebP descomprimido (la guía pesaba 80 MB)
 * mientras que un JPEG lo mete tal cual. Se usa `sips`, que viene con macOS;
 * por eso los scripts que dependen de esto sólo funcionan en un Mac.
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const work = mkdtempSync(join(tmpdir(), 'trip-jpeg-'));
const done = new Map<string, Uint8Array | null>();
let n = 0;

/** Los bytes JPEG de la foto, o `null` si no es una imagen que se pueda convertir. */
export function toJpeg(src: string): Uint8Array | null {
  const known = done.get(src);
  if (known !== undefined) return known;
  const m = /^data:image\/(webp|jpeg|png);base64,/.exec(src);
  let out: Uint8Array | null = null;
  if (m) {
    const bytes = Buffer.from(src.slice(m[0].length), 'base64');
    if (m[1] === 'jpeg') {
      out = new Uint8Array(bytes);
    } else {
      n += 1;
      const source = join(work, `in-${n}.${m[1]}`);
      const target = join(work, `out-${n}.jpg`);
      writeFileSync(source, bytes);
      try {
        execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', source, '--out', target], { stdio: 'ignore' });
        out = new Uint8Array(readFileSync(target));
      } catch {
        out = null;
      }
    }
  }
  done.set(src, out);
  return out;
}

export function cleanUp(): void {
  rmSync(work, { recursive: true, force: true });
}
