/**
 * Genera la guía ilustrada del viaje: una página HTML con fotos, cada día y
 * las reservas al final, pensada para pasarla a PDF y leerla en la tableta.
 *
 *   npm run guide -- <viaje.trip.json> <salida.html>
 *
 * Para el PDF, con Chrome (respeta el tamaño de página del propio documento):
 *   "<Chrome>" --headless=new --no-pdf-header-footer --print-to-pdf=<salida.pdf> file://<salida.html>
 *
 * Lleva referencias de reserva: se escribe fuera del repositorio.
 */

import { readFileSync, writeFileSync } from 'node:fs';

import type { TripFile } from '../src/model/types.ts';
import { validateFile } from '../src/validate/validate.ts';
import { renderGuide } from '../src/render/book.ts';
import { toJpeg, cleanUp } from './jpeg.ts';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Uso: npm run guide -- <viaje.trip.json> <salida.html>');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(input, 'utf8'));
const result = validateFile(raw);
if (result.errors > 0) {
  console.error(result.report);
  process.exit(1);
}

const trip = raw as TripFile;
const now = new Date();
const generatedAt = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
// Las fotos, en JPEG: así el PDF pesa mucho menos (ver `jpeg.ts`).
const photo = (src: string) => {
  const data = toJpeg(src);
  return data ? `data:image/jpeg;base64,${Buffer.from(data).toString('base64')}` : null;
};
writeFileSync(output, renderGuide(trip.payload, { version: trip.version, generatedAt, photo }));
cleanUp();
console.log(`Guía escrita en ${output}`);
