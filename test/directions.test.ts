/**
 * «Cómo llegar», consejos y audioguía: los tres campos nuevos del formato.
 * Se comprueba que el trayecto sale en la copia en papel (que es donde hace
 * falta si el teléfono falla) y que el validador caza un capítulo de audio
 * que apunta a un día o a un sitio que no existen.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { TripFile } from '../src/model/types.ts';
import { renderPrint } from '../src/render/print.ts';
import { validatePlan } from '../src/validate/plan.ts';

const load = (): TripFile =>
  JSON.parse(readFileSync(fileURLToPath(new URL('../Prep Docs/sevilla-test.trip.json', import.meta.url)), 'utf8'));

describe('cómo llegar y audioguía', () => {
  test('el trayecto sale en la copia en papel, con sus pasos y alternativas', () => {
    const trip = load();
    const w = trip.payload.days[0].waypoints[1];
    w.getThere = {
      summary: { es: 'Metro L1 · 15 min · 1,40 €', en: 'Metro L1 · 15 min · EUR 1.40' },
      steps: [{ es: 'Sal por <la> puerta norte', en: 'Leave by <the> north door' }],
      alternatives: [{ es: 'Taxi: 8 €', en: 'Taxi: EUR 8' }],
    };
    const html = renderPrint(trip.payload, { version: trip.version });
    const lang = trip.payload.primaryLanguage;
    assert.ok(html.includes(lang === 'es' ? 'Metro L1 · 15 min · 1,40 €' : 'Metro L1 · 15 min · EUR 1.40'));
    assert.ok(html.includes('&lt;'), 'los pasos se escapan');
    assert.ok(html.includes('Or: Taxi'));
  });

  test('un trayecto bien formado y una lista de audio correcta no añaden problemas', () => {
    const trip = load();
    const before = validatePlan(trip.payload).length;
    const day = trip.payload.days[0];
    day.waypoints[1].getThere = { summary: { es: 'A pie', en: 'On foot' }, steps: [] };
    trip.payload.audio = [{ file: 'a.m4a', title: 'Uno', day: day.id, place: day.waypoints[0].place }];
    assert.equal(validatePlan(trip.payload).length, before);
  });

  test('audio que apunta a un día o sitio inexistente, o repetido, es un error', () => {
    const trip = load();
    trip.payload.audio = [
      { file: 'a.m4a', title: 'Uno', day: 'no-existe' },
      { file: 'b.m4a', title: 'Dos', place: 'no-existe' },
      { file: 'a.m4a', title: 'Tres' },
    ];
    const codes = validatePlan(trip.payload).map((i) => i.code);
    assert.ok(codes.includes('E103'));
    assert.ok(codes.includes('E102'));
    assert.ok(codes.includes('E104'));
  });
});
