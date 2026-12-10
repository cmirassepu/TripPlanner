/**
 * La copia en papel es el plan B si el teléfono falla: tiene que llevar lo que
 * no se puede reconstruir de memoria. Se comprueba con Sevilla que salen todos
 * los días y paradas, y con un viaje mínimo que salen las referencias de las
 * reservas, la confirmación del hotel y el nombre local para el taxista.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { TripFile, TripPayload } from '../src/model/types.ts';
import { renderPrint } from '../src/render/print.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);

describe('copia en papel', () => {
  test('salen todos los días y el nombre de cada parada', () => {
    const html = renderPrint(trip.payload, { version: trip.version });
    const count = (html.match(/<article class="day">/g) ?? []).length;
    assert.equal(count, trip.payload.days.length);
    for (const d of trip.payload.days) {
      for (const w of d.waypoints) {
        const name = trip.payload.places[w.place].name.replace(/&/g, '&amp;').replace(/'/g, '&#39;');
        assert.ok(html.includes(name), `falta ${name}`);
      }
    }
  });

  const mini: TripPayload = {
    title: { en: 'Mini <trip>' },
    startDate: '2026-12-30',
    endDate: '2026-12-31',
    defaultTimezone: 'Asia/Bangkok',
    languages: ['en'],
    primaryLanguage: 'en',
    currency: 'THB',
    stays: [{ id: 's1', name: 'Hotel Uno', place: 'hotel', from: '2026-12-30', to: '2026-12-31', confirmation: 'CONF123' }],
    bookings: [
      { id: 'b1', kind: 'flight', title: { en: 'A to B' }, date: '2026-12-30', ref: 'ABC999', status: 'confirmed' },
      { id: 'b2', kind: 'activity', title: { en: 'Boat' }, date: '2026-12-31', status: 'pending' },
    ],
    places: {
      hotel: {
        id: 'hotel',
        name: 'Hotel Uno',
        nameLocal: 'โรงแรม',
        addressLocal: 'ถนน 1',
        coords: [13.7, 100.5],
        coordsSource: 'user',
        hours: { default: null },
        contact: { phone: '+66 2 000 0000' },
      },
      bar: { id: 'bar', name: 'Late bar', coords: null, coordsSource: 'unresolved', hours: { default: [['18:00', '02:00']] } },
      lunch: { id: 'lunch', name: 'Lunch nearby', coords: null, coordsSource: 'unresolved', hours: { default: null } },
    },
    days: [
      {
        id: 'd1',
        date: '2026-12-30',
        type: 'explore',
        stay: 's1',
        startTime: '22:00',
        waypoints: [
          { id: 'w1', place: 'hotel', duration: 0, travelFrom: 0 },
          { id: 'w2', place: 'lunch', duration: 60, travelFrom: 10, choices: ['bar'] },
          { id: 'w3', place: 'bar', duration: 90, travelFrom: 30, notes: [{ type: 'warn', text: { en: 'Cash only' } }] },
        ],
      },
    ],
  };
  const html = renderPrint(mini);

  test('las referencias de reserva y la confirmación del hotel salen', () => {
    assert.match(html, /ABC999/);
    assert.match(html, /CONF123/);
    assert.match(html, /NOT CONFIRMED/);
  });

  test('el nombre y la dirección locales salen para el taxista', () => {
    assert.match(html, /โรงแรม/);
    assert.match(html, /ถนน 1/);
  });

  test('una hora pasada la medianoche lleva «+1» en vez de envolver en silencio', () => {
    // 22:00 + 10 + 60 + 30 = 23:40 de llegada, y sale a la 01:10 del día siguiente.
    assert.match(html, /23:40–01:10 \+1/);
  });

  test('las opciones de una comida y los avisos salen', () => {
    assert.match(html, /Options: Late bar/);
    assert.match(html, /! Cash only/);
  });

  test('el texto del archivo se escapa', () => {
    assert.match(html, /Mini &lt;trip&gt;/);
    assert.doesNotMatch(html, /<trip>/);
  });
});
