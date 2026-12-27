import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { audiosOf, clock, findHotel, parseRoute, pickLang, type Hotel, type Tour } from '../src/tour/model.ts';

const web = new URL('../web/tour/', import.meta.url);
const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, web), 'utf8')) as T;
const hotels = load<Record<string, Hotel>>('data/hotels.json');

test('el QR sólo abre hoteles que existen y siguen activos', () => {
  assert.equal(findHotel(hotels, 'hotel-demo')?.name, 'Hotel Demo');
  for (const code of ['hotel-demo-ended', 'otro', 'constructor', '', null]) assert.equal(findHotel(hotels, code), null);
});

test('una parada que no existe lleva a la lista', () => {
  assert.deepEqual(parseRoute('#/stop/2', 4), { name: 'stop', index: 1 });
  for (const h of ['#/stop/0', '#/stop/5', '#/stop/x']) assert.deepEqual(parseRoute(h, 4), { name: 'list' });
  assert.deepEqual(parseRoute('', 4), { name: 'welcome' });
});

test('el idioma sale del teléfono, y si no lo hay, inglés', () => {
  assert.equal(pickLang(null, ['es-MX', 'en']), 'es');
  assert.equal(pickLang(null, ['de-DE', 'fr']), 'en');
  assert.equal(pickLang('es', ['en-GB']), 'es');
  assert.equal(clock(65), '1:05');
});

test('cada recorrido tiene todos sus audios, tal como los anuncia', () => {
  for (const h of Object.values(hotels)) {
    const tour = load<Tour>(`data/${h.tour}.json`);
    for (const lang of ['es', 'en'] as const) {
      assert.equal(audiosOf(tour, lang).length, tour.stops.length);
      for (const a of audiosOf(tour, lang)) {
        const data = readFileSync(new URL(`audio/${a.file}`, web));
        assert.equal(data.length, a.bytes);
        assert.equal(createHash('sha256').update(data).digest('hex').slice(0, 8), a.v);
      }
    }
  }
});
