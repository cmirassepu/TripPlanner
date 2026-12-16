/**
 * Los seguros van al final de «All bookings» y en la copia impresa. Lo que
 * importa es que el número de póliza y el teléfono de urgencias salgan, y que
 * el teléfono se pueda pulsar para llamar desde el extranjero.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { Insurance, TripFile, TripPayload } from '../src/model/types.ts';
import type { AppState } from '../src/ui/state.ts';
import { validatePlan } from '../src/validate/plan.ts';
import { renderPrint } from '../src/render/print.ts';
import { bookingsScreen } from '../src/ui/screens.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);

const travel: Insurance = {
  id: 'travel',
  title: { en: 'Travel insurance', es: 'Seguro de viaje' },
  provider: 'XCover',
  ref: 'POL 123 456',
  phones: [{ label: { en: 'Medical emergency', es: 'Urgencias' }, number: '+31 970 1025 7940' }],
  lines: [{ en: 'Call before going to hospital', es: 'Llama antes de ir al hospital' }],
};

function withInsurance(insurance: Insurance[]): TripPayload {
  return { ...trip.payload, insurance };
}

describe('seguros', () => {
  test('un seguro bien escrito no da avisos', () => {
    const issues = validatePlan(withInsurance([travel])).filter((i) => i.path.startsWith('insurance'));
    assert.deepEqual(issues, []);
  });

  test('un teléfono sin prefijo internacional es un error', () => {
    const bad = { ...travel, phones: [{ label: { en: 'Call', es: 'Llamar' }, number: '970 1025 7940' }] };
    const issues = validatePlan(withInsurance([bad])).filter((i) => i.path.startsWith('insurance'));
    assert.equal(issues.length, 1);
    assert.equal(issues[0].code, 'E111');
  });

  test('un id repetido es un error', () => {
    const issues = validatePlan(withInsurance([travel, travel])).filter((i) => i.path.startsWith('insurance'));
    assert.ok(issues.some((i) => i.code === 'E104'));
  });

  test('sale al final de «All bookings», con el teléfono para pulsar', () => {
    const state = { route: { name: 'bookings', tripId: trip.tripId }, plan: withInsurance([travel]), clock: {}, showPast: true } as unknown as AppState;
    const html = bookingsScreen(state);
    assert.ok(html.includes('<h2>Insurance</h2>'));
    assert.ok(html.includes('POL 123 456'));
    assert.ok(html.includes('href="tel:+3197010257940"'));
    assert.ok(html.indexOf('<h2>Insurance</h2>') > html.lastIndexOf('class="panel bk"'), 'el seguro va detrás de las reservas');
  });

  test('sin seguros, la página no cambia', () => {
    const state = { route: { name: 'bookings', tripId: trip.tripId }, plan: trip.payload, clock: {}, showPast: true } as unknown as AppState;
    assert.ok(!bookingsScreen(state).includes('Insurance'));
  });

  test('sale en la copia impresa', () => {
    const html = renderPrint(withInsurance([travel]), {});
    assert.ok(html.includes('<h2>Insurance</h2>'));
    assert.ok(html.includes('POL 123 456'));
    assert.ok(html.includes('+31 970 1025 7940'));
  });
});
