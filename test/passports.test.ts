/**
 * Las copias de los pasaportes. Lo que importa es que salgan en «All
 * bookings» cualquier día, que cada viajero tenga su pantalla con la copia y
 * el número, y que el validador avise de un pasaporte que caduca demasiado
 * pronto o de una imagen que dependa de la red.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { PassportCopy, TripFile, TripPayload } from '../src/model/types.ts';
import type { AppState } from '../src/ui/state.ts';
import { parseRoute, routeHash } from '../src/ui/state.ts';
import { validatePlan } from '../src/validate/plan.ts';
import { bookingsScreen, passportScreen } from '../src/ui/screens.ts';
import { renderPrint } from '../src/render/print.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);

const JPG = 'data:image/jpeg;base64,/9j/4AAQ';

const ana: PassportCopy = { name: 'Ana', image: JPG, number: 'XA1234567', country: 'Spain', expires: '2031-05-02' };
const luis: PassportCopy = { name: 'Luis', image: JPG, number: 'YB7654321', country: 'Poland', expires: '2030-01-10' };

function withPassports(passports: PassportCopy[]): TripPayload {
  return { ...trip.payload, passports };
}

function passportIssues(passports: PassportCopy[]) {
  return validatePlan(withPassports(passports)).filter((i) => i.path.startsWith('passports'));
}

function stateAt(route: AppState['route'], plan: TripPayload): AppState {
  return { route, plan, storage: { installed: true }, clock: {}, showPast: true } as unknown as AppState;
}

describe('copias de los pasaportes', () => {
  test('una copia bien escrita no da avisos', () => {
    assert.deepEqual(passportIssues([ana, luis]), []);
  });

  test('una imagen que no va dentro del archivo es un error', () => {
    const issues = passportIssues([{ ...ana, image: 'https://example.com/p.jpg' }]);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, 'E111');
  });

  test('sin nombre es un error', () => {
    assert.ok(passportIssues([{ ...ana, name: ' ' }]).some((i) => i.code === 'E100'));
  });

  test('caducar antes de volver es un error; con menos de seis meses de margen, un aviso', () => {
    const end = trip.payload.endDate;
    assert.ok(passportIssues([{ ...ana, expires: end }]).some((i) => i.code === 'E140'));
    const soon = new Date(`${end}T00:00:00Z`);
    soon.setUTCMonth(soon.getUTCMonth() + 3);
    const warn = passportIssues([{ ...ana, expires: soon.toISOString().slice(0, 10) }]);
    assert.equal(warn.length, 1);
    assert.equal(warn[0].code, 'W270');
    assert.equal(warn[0].severity, 'warning');
    assert.ok(passportIssues([{ ...ana, expires: '02/05/2031' }]).some((i) => i.code === 'E111'));
  });

  test('la ruta de una copia va y vuelve', () => {
    const route = { name: 'passport', tripId: trip.tripId, holder: 1 } as const;
    assert.deepEqual(parseRoute(routeHash(route)), route);
  });

  test('salen en «All bookings» con un botón por viajero', () => {
    const html = bookingsScreen(stateAt({ name: 'bookings', tripId: trip.tripId }, withPassports([ana, luis])));
    assert.ok(html.includes('<h2>Passports</h2>'));
    assert.ok(html.includes(routeHash({ name: 'passport', tripId: trip.tripId, holder: 0 })));
    assert.ok(html.includes(routeHash({ name: 'passport', tripId: trip.tripId, holder: 1 })));
    const none = bookingsScreen(stateAt({ name: 'bookings', tripId: trip.tripId }, trip.payload));
    assert.ok(!none.includes('Passports'), 'sin copias no sale la sección');
  });

  test('la pantalla del viajero lleva su copia, su número y a los demás', () => {
    const html = passportScreen(stateAt({ name: 'passport', tripId: trip.tripId, holder: 1 }, withPassports([ana, luis])));
    assert.ok(html.includes('<h1>Luis</h1>'));
    assert.ok(html.includes(`src="${JPG}"`));
    assert.ok(html.includes('YB7654321'));
    assert.ok(!html.includes('XA1234567'), 'el número de otro viajero no sale');
    assert.ok(html.includes(routeHash({ name: 'passport', tripId: trip.tripId, holder: 0 })));
  });

  test('un viajero que no existe no rompe la pantalla', () => {
    const html = passportScreen(stateAt({ name: 'passport', tripId: trip.tripId, holder: 9 }, withPassports([ana])));
    assert.ok(html.includes('not found'));
  });

  test('la copia impresa no las lleva', () => {
    const html = renderPrint(withPassports([ana, luis]));
    assert.ok(!html.includes('XA1234567'));
    assert.ok(!html.includes(JPG));
  });
});
