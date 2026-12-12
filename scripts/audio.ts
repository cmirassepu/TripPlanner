/**
 * Prepara la audioguía para la app.
 *
 *   npm run audio -- <guiones> <audios> <viaje.trip.json> <salida>
 *
 * · `<guiones>`: la carpeta con un `.txt` por capítulo (la misma de
 *   `npm run audiobook`). El nombre empieza por el id del día (`d04-…`) y la
 *   primera línea es el título. Un `places.json` opcional dice a qué sitio
 *   pertenece cada capítulo: `{ "d04-1-wat-pho-1-…": "wat-pho" }`; vale un
 *   prefijo del nombre.
 * · `<audios>`: la carpeta donde el programa de voz deja `00.m4a`, `01.m4a`…,
 *   numerados en el orden de los capítulos del libro.
 * · `<salida>`: ahí se copian los audios con el nombre del capítulo, que es
 *   como la app los reconoce al cargarlos.
 *
 * Y escribe en el viaje la lista `audio`, con todos los capítulos escritos,
 * tengan audio ya o no: la app enseña apagado el que falta. Se puede repetir
 * cada vez que haya capítulos nuevos.
 */

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { AudioTrack, TripFile } from '../src/model/types.ts';

const [scripts, audios, tripPath, out] = process.argv.slice(2);
if (!scripts || !audios || !tripPath || !out) {
  console.error('Uso: npm run audio -- <guiones> <audios> <viaje.trip.json> <salida>');
  process.exit(2);
}

const names = readdirSync(scripts)
  .filter((n) => n.endsWith('.txt') && !/^readme/i.test(n))
  .sort();
const placesPath = join(scripts, 'places.json');
const placeOf: Record<string, string> = existsSync(placesPath) ? JSON.parse(readFileSync(placesPath, 'utf8')) : {};

const trip: TripFile = JSON.parse(readFileSync(tripPath, 'utf8'));
const plan = trip.payload;
mkdirSync(out, { recursive: true });

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean);
const tracks: AudioTrack[] = [];
let copied = 0;
let bytes = 0;
const problems: string[] = [];

names.forEach((name, i) => {
  const base = name.replace(/\.txt$/, '');
  const text = readFileSync(join(scripts, name), 'utf8').trim();
  const title = text.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  const number = String(i).padStart(2, '0');
  const source = join(audios, `${number}.m4a`);
  const timing = join(audios, `${number}.json`);
  const file = `${base}.m4a`;

  let minutes = Math.max(1, Math.round(words(text).length / 150));
  if (existsSync(source)) {
    // Comprobación de que el audio nº i es de verdad este capítulo: lo primero
    // que dice la voz tiene que ser el título. Si el libro que se pasó a voz
    // tenía otro orden, mejor no copiar que copiar el audio de otro sitio.
    let matches = true;
    if (existsSync(timing)) {
      const lines: { t: number; text: string }[] = JSON.parse(readFileSync(timing, 'utf8'));
      const spoken = words(lines.slice(0, 4).map((l) => l.text).join(' ')).join(' ');
      matches = spoken.startsWith(words(title).slice(0, 3).join(' '));
      const last = lines[lines.length - 1];
      if (matches && last) minutes = Math.max(1, Math.round((last.t + 8) / 60));
    }
    if (matches) {
      const target = join(out, file);
      if (!existsSync(target) || statSync(target).size !== statSync(source).size) copyFileSync(source, target);
      copied++;
      bytes += statSync(source).size;
    } else {
      problems.push(`${number}.m4a no empieza por «${title}»: no se copia`);
    }
  }

  const day = /^(d\d+)-/.exec(base)?.[1];
  const key = Object.keys(placeOf)
    .filter((k) => base.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  const place = key ? placeOf[key] : undefined;
  if (day && !plan.days.some((d) => d.id === day)) problems.push(`${name}: el día ${day} no existe en el viaje`);
  if (place && !plan.places[place]) problems.push(`${name}: el sitio ${place} no existe en el viaje`);
  tracks.push({
    file,
    // «Wat Pho. Part two. The reclining Buddha.» → sin el punto final, que en un botón sobra.
    title: title.replace(/\.$/, ''),
    minutes,
    day: day && plan.days.some((d) => d.id === day) ? day : null,
    place: place && plan.places[place] ? place : null,
  });
});

const before = JSON.stringify(plan.audio ?? []);
plan.audio = tracks;
if (JSON.stringify(tracks) !== before) {
  trip.version += 1;
  trip.generated = new Date().toISOString();
  writeFileSync(tripPath, JSON.stringify(trip, null, 1), 'utf8');
  console.log(`Viaje: ${tracks.length} capítulos en audio[], versión ${trip.version}`);
} else {
  console.log(`Viaje: sin cambios (${tracks.length} capítulos)`);
}
console.log(`Audio: ${copied} de ${names.length} capítulos copiados a ${out} (${(bytes / 1024 ** 2).toFixed(0)} MB)`);
console.log(`Sin sitio: ${tracks.filter((t) => !t.place).map((t) => t.file).join(', ') || 'ninguno'}`);
for (const p of problems) console.log(`! ${p}`);
