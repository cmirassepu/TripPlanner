/**
 * La guía y el libro de lectura salen del mismo reparto por tramos. Se
 * comprueba con Sevilla que cada día cae en un tramo y sólo en uno, que ningún
 * sitio se repite, y que los capítulos del libro son XHTML bien cerrado (un
 * lector de libros rechaza el archivo entero por una etiqueta sin cerrar).
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { TripFile } from '../src/model/types.ts';
import { legs, readerChapters, renderGuide } from '../src/render/book.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);
const plan = trip.payload;

describe('el viaje como libro', () => {
  const all = legs(plan);

  test('cada día cae en un tramo, y sólo en uno', () => {
    const ids = all.flatMap((l) => l.days.map((d) => d.id));
    assert.deepEqual([...ids].sort(), plan.days.map((d) => d.id).sort());
  });

  test('ningún sitio sale dos veces', () => {
    const ids = all.flatMap((l) => [...l.sights, ...l.food, ...l.nearby].map((p) => p.id));
    assert.equal(new Set(ids).size, ids.length);
  });

  test('los capítulos del libro cierran todas sus etiquetas', () => {
    for (const chapter of readerChapters(plan, () => 'images/x.jpg')) {
      const stack: string[] = [];
      for (const m of chapter.body.matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/g)) {
        if (m[3]) continue;
        if (m[1]) assert.equal(stack.pop(), m[2], `cierre inesperado de ${m[2]} en ${chapter.title}`);
        else stack.push(m[2]);
      }
      assert.deepEqual(stack, []);
      assert.doesNotMatch(chapter.body, /&(?!amp;|lt;|gt;|quot;|#39;)/);
    }
  });

  test('la guía lleva todos los días y las reservas al final', () => {
    const html = renderGuide(plan);
    assert.equal((html.match(/<article class="day">/g) ?? []).length, plan.days.length);
    assert.match(html, /id="bookings"/);
  });
});
