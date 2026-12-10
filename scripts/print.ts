/**
 * Genera la copia en papel de un viaje: una página HTML para imprimir, con las
 * reservas, los hoteles y cada día con sus horas.
 *
 *   npm run print -- <viaje.trip.json> <salida.html>
 *
 * El resultado lleva datos personales (referencias de reserva): se escribe
 * fuera del repositorio, junto al archivo del viaje. Antes de generar se
 * valida: con errores no sale nada.
 */

import { readFileSync, writeFileSync } from 'node:fs';

import type { TripFile } from '../src/model/types.ts';
import { validateFile } from '../src/validate/validate.ts';
import { renderPrint } from '../src/render/print.ts';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Uso: npm run print -- <viaje.trip.json> <salida.html>');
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
const generatedAt = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace('T', ' ');
writeFileSync(output, renderPrint(trip.payload, { version: trip.version, generatedAt }));
console.log(`Copia en papel escrita en ${output}`);
