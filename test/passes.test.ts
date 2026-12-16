/**
 * Los pases con QR (la tarjeta de llegada de un país). Lo que importa es que
 * salgan en las reservas del día en que se enseñan, que cada viajero tenga su
 * pantalla con el QR y el número, y que el validador no deje pasar un QR que
 * dependa de la red.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Pass, TripFile, TripPayload } from '../src/model/types.ts';
import type { AppState } from '../src/ui/state.ts';
import { parseRoute, routeHash } from '../src/ui/state.ts';
import { validatePlan } from '../src/validate/plan.ts';
import { bookingsScreen, dayScreen, passScreen } from '../src/ui/screens.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

const arrival: Pass = {
  id: 'arrival-card',
  title: { en: 'Arrival card', es: 'Tarjeta de llegada' },
  date: '2026-09-14',
  lines: [{ en: 'Show it at immigration', es: 'Se enseña en inmigración' }],
  holders: [
    { name: 'Ana', ref: 'AB12345', code: PNG },
    { name: 'Luis', ref: 'CD67890', code: PNG },
  ],
};

function withPasses(passes: Pass[]): TripPayload {
  return { ...trip.payload, passes };
}

function passIssues(passes: Pass[]) {
  return validatePlan(withPasses(passes)).filter((i) => i.path.startsWith('passes'));
}

function stateAt(route: AppState['route'], plan: TripPayload): AppState {
  return { route, plan, storage: { installed: true }, clock: {} } as unknown as AppState;
}

describe('pases con QR', () => {
  test('un pase bien escrito no da avisos', () => {
    assert.deepEqual(passIssues([arrival]), []);
  });

  test('un QR que no va dentro del archivo es un error', () => {
    const bad = { ...arrival, holders: [{ name: 'Ana', code: 'https://example.com/qr.png' }] };
    const issues = passIssues([bad]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, 'E111');
  });

  test('sin viajeros, sin fecha o con el id repetido es un error', () => {
    assert.ok(passIssues([{ ...arrival, holders: [] }]).some((i) => i.code === 'E100'));
    assert.ok(passIssues([{ ...arrival, date: '' }]).some((i) => i.code === 'E100'));
    assert.ok(passIssues([{ ...arrival, date: '14/09/2026' }]).some((i) => i.code === 'E111'));
    assert.ok(passIssues([arrival, arrival]).some((i) => i.code === 'E104'));
  });

  test('la ruta de un pase va y vuelve', () => {
    const route = { name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 1 } as const;
    assert.deepEqual(parseRoute(routeHash(route)), route);
  });

  test('sale primero en las reservas de su día, con un botón por viajero', () => {
    const html = dayScreen(stateAt({ name: 'day', tripId: trip.tripId, dayId: 'd02', tab: 'bookings' }, withPasses([arrival])));
    assert.ok(html.includes('pass-card'));
    assert.ok(html.includes(routeHash({ name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 0 })));
    assert.ok(html.includes(routeHash({ name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 1 })));
    const other = dayScreen(stateAt({ name: 'day', tripId: trip.tripId, dayId: 'd01', tab: 'bookings' }, withPasses([arrival])));
    assert.ok(!other.includes('pass-card'), 'otro día no lo enseña');
  });

  test('sale en «All bookings»', () => {
    // El viaje de ejemplo ya pasó: se piden también las reservas pasadas.
    const html = bookingsScreen({ ...stateAt({ name: 'bookings', tripId: trip.tripId }, withPasses([arrival])), showPast: true });
    assert.ok(html.includes('pass-card'));
  });

  test('la pantalla del viajero lleva su QR, su número y a los demás', () => {
    const html = passScreen(stateAt({ name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 1 }, withPasses([arrival])));
    assert.ok(html.includes('<h1>Luis</h1>'));
    assert.ok(html.includes(`src="${PNG}"`));
    assert.ok(html.includes('CD67890'));
    assert.ok(!html.includes('AB12345'), 'el número de otro viajero no sale');
    assert.ok(html.includes(routeHash({ name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 0 })));
  });

  test('un pase o un viajero que no existe no rompe la pantalla', () => {
    const plan = withPasses([arrival]);
    assert.ok(passScreen(stateAt({ name: 'pass', tripId: trip.tripId, passId: 'nope', holder: 0 }, plan)).includes('not found'));
    assert.ok(passScreen(stateAt({ name: 'pass', tripId: trip.tripId, passId: 'arrival-card', holder: 9 }, plan)).includes('not found'));
  });
});
