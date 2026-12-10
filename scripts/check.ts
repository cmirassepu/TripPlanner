/**
 * Valida un archivo de viaje y enseña el informe completo.
 *
 *   npm run check -- <archivo.json>
 *
 * Sale con 1 si hay errores, para poder usarlo en una cadena de comandos.
 */

import { readFileSync } from 'node:fs';

import { validateFile } from '../src/validate/validate.ts';

const [input] = process.argv.slice(2);
if (!input) {
  console.error('Uso: npm run check -- <archivo.json>');
  process.exit(2);
}

const result = validateFile(JSON.parse(readFileSync(input, 'utf8')));
console.log(result.report);
process.exit(result.errors > 0 ? 1 : 0);
