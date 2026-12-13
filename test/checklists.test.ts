/**
 * Las listas para marcar: qué se marca, para qué hotel vale la marca, lo que
 * se añade desde la app y lo que el validador no deja pasar.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { TripFile, TripPayload, Checklist } from '../src/model/types.ts';
import {
  emptyChecklistState,
  visibleLists,
  checkoutStay,
  scopeOf,
  tickKey,
  sectionsOf,
  progress,
  toggle,
  addItem,
  removeItem,
  clearTicks,
  moveItem,
  setHideDone,
  normalizeChecks,
} from '../src/core/checklists.ts';
import { validateFile } from '../src/validate/validate.ts';
import { parseRoute, routeHash, type Route } from '../src/ui/state.ts';

const root = new URL('../', import.meta.url);
const trip: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('Prep Docs/sevilla-test.trip.json', root)), 'utf8'),
);

const packing: Checklist = {
  id: 'packing',
  title: 'Packing',
  sections: [
    { title: 'Papers', items: [{ id: 'passports', text: 'Passports' }, { id: 'cards', text: 'Cards' }] },
    { title: 'Clothes', items: [{ id: 'hat', text: 'Sun hat', note: 'Ayutthaya has no shade' }] },
  ],
};
const checkout: Checklist = {
  id: 'checkout',
  title: 'Check-out',
  reset: 'stay',
  sections: [{ items: [{ id: 'safe', text: 'Safe: open and empty' }] }],
};
const record: Checklist = { id: 'family', title: 'Family', inApp: false, sections: [] };

/** Tres hoteles seguidos y un hueco de una noche en avión entre el primero y el segundo. */
const plan: TripPayload = {
  ...trip.payload,
  stays: [
    { id: 'a', name: 'Hotel A', from: '2026-12-17', to: '2026-12-18' },
    { id: 'b', name: 'Hotel B', from: '2026-12-19', to: '2026-12-23' },
    { id: 'c', name: 'Hotel C', from: '2026-12-23', to: '2026-12-25' },
  ],
  checklists: [packing, checkout, record],
};

describe('listas', () => {
  test('las que son sólo un registro no salen en la app', () => {
    assert.deepEqual(visibleLists(plan).map((l) => l.id), ['packing', 'checkout']);
  });

  test('el hotel del que se sale: el que se deja hoy, si no el que se ocupa', () => {
    assert.equal(checkoutStay(plan, '2026-12-10')?.id, 'a', 'antes del viaje, el primero');
    assert.equal(checkoutStay(plan, '2026-12-18')?.id, 'a', 'el día que se deja');
    assert.equal(checkoutStay(plan, '2026-12-20')?.id, 'b', 'a media estancia');
    assert.equal(checkoutStay(plan, '2026-12-23')?.id, 'b', 'el cambio de hotel es la salida del primero');
    assert.equal(checkoutStay(plan, '2027-02-01')?.id, 'c', 'después del viaje, el último');
  });

  test('la marca de la salida de hotel vale para ese hotel; la del equipaje, siempre', () => {
    let state = emptyChecklistState('t');
    state = toggle(state, tickKey('checkout', scopeOf(plan, checkout, '2026-12-18'), 'safe'));
    state = toggle(state, tickKey('packing', scopeOf(plan, packing, '2026-12-18'), 'passports'));

    assert.equal(progress(plan, checkout, state, '2026-12-18').done, 1);
    assert.equal(progress(plan, checkout, state, '2026-12-23').done, 0, 'el hotel siguiente empieza limpio');
    assert.equal(progress(plan, packing, state, '2026-12-23').done, 1);
  });

  test('marcar dos veces desmarca, y no toca el estado de antes', () => {
    const before = emptyChecklistState('t');
    const once = toggle(before, 'packing/-/hat');
    assert.deepEqual(before.ticks, {});
    assert.deepEqual(toggle(once, 'packing/-/hat').ticks, {});
  });

  test('lo añadido va al final de su sección y cuenta en el total', () => {
    let state = addItem(emptyChecklistState('t'), 'packing', 1, '  Leech   socks ', 'u1');
    state = addItem(state, 'packing', 9, 'Torch', 'u2');
    const sections = sectionsOf(packing, state);
    assert.deepEqual(sections[1].items.map((i) => i.text), ['Sun hat', 'Leech socks', 'Torch']);
    assert.equal(sections[1].items[1].added, true);
    assert.equal(progress(plan, packing, state, '2026-12-18').total, 5);
    assert.equal(addItem(state, 'packing', 0, '   ', 'u3'), state, 'un texto vacío no añade nada');
  });

  test('una lista sin secciones tiene una para poder añadir', () => {
    const state = addItem(emptyChecklistState('t'), 'family', 0, 'Kindle', 'u1');
    const sections = sectionsOf(record, state);
    assert.equal(sections.length, 1);
    assert.equal(sections[0].title, null);
    assert.equal(sections[0].items[0].text, 'Kindle');
  });

  test('quitar lo añadido quita también sus marcas', () => {
    let state = addItem(emptyChecklistState('t'), 'checkout', 0, 'Laundry', 'u1');
    state = toggle(state, 'checkout/a/u1');
    state = toggle(state, 'checkout/b/u1');
    state = toggle(state, 'checkout/a/safe');
    state = removeItem(state, 'checkout', 'u1');
    assert.deepEqual(state.added.checkout, []);
    assert.deepEqual(Object.keys(state.ticks), ['checkout/a/safe']);
  });

  test('desmarcar todo sólo toca esa lista y ese hotel', () => {
    let state = emptyChecklistState('t');
    for (const key of ['checkout/a/safe', 'checkout/b/safe', 'packing/-/hat']) state = toggle(state, key);
    state = clearTicks(state, 'checkout', 'a');
    assert.deepEqual(Object.keys(state.ticks).sort(), ['checkout/b/safe', 'packing/-/hat']);
  });

  test('las rutas de las listas sobreviven al hash', () => {
    const routes: Route[] = [
      { name: 'lists', tripId: trip.tripId },
      { name: 'list', tripId: trip.tripId, listId: 'packing' },
    ];
    for (const route of routes) assert.deepEqual(parseRoute(routeHash(route)), route);
  });
});

describe('validador de listas', () => {
  const check = (checklists: unknown) =>
    validateFile({ ...trip, payload: { ...trip.payload, checklists } as TripPayload }).issues.filter((i) =>
      i.path.startsWith('checklists'),
    );

  test('unas listas bien hechas no dan avisos', () => {
    assert.deepEqual(check([packing, checkout, record]), []);
  });

  test('ids repetidos, campos ausentes y un reset desconocido', () => {
    const issues = check([
      packing,
      { ...packing, title: 'Again' },
      { id: 'bad', title: 'Bad', reset: 'day', sections: [{ items: [{ id: 'x', text: 'X' }, { id: 'x', text: 'Y' }, { id: 'y' }] }] },
      { id: 'notitle', sections: [] },
    ]);
    const codes = issues.map((i) => `${i.code} ${i.path}`).sort();
    assert.deepEqual(codes, [
      'E100 checklists.bad.sections[0].items[2]',
      'E100 checklists.notitle',
      'E104 checklists.bad.x',
      'E104 checklists.packing',
      'E111 checklists.bad.reset',
    ]);
  });

  test('si no es una lista se dice, sin romper', () => {
    assert.deepEqual(check({}).map((i) => i.code), ['E111']);
  });
});

describe('orden a mano y lo hecho escondido', () => {
  const ids = (st: ReturnType<typeof emptyChecklistState>, section = 0) =>
    sectionsOf(packing, st)[section].items.map((i) => i.id);

  test('mover delante de otro y al final, dentro de la sección', () => {
    let st = addItem(emptyChecklistState('t'), 'packing', 0, 'Copies', 'u1');
    assert.deepEqual(ids(st), ['passports', 'cards', 'u1']);
    st = moveItem(st, packing, 0, 'u1', 'passports');
    assert.deepEqual(ids(st), ['u1', 'passports', 'cards']);
    st = moveItem(st, packing, 0, 'passports', null);
    assert.deepEqual(ids(st), ['u1', 'cards', 'passports']);
    // La otra sección no se toca.
    assert.deepEqual(ids(st, 1), ['hat']);
  });

  test('lo añadido después del orden va al final; lo que no existe no cuenta', () => {
    let st = moveItem(emptyChecklistState('t'), packing, 0, 'cards', 'passports');
    st = addItem(st, 'packing', 0, 'Copies', 'u1');
    assert.deepEqual(ids(st), ['cards', 'passports', 'u1']);
    st = removeItem(st, 'packing', 'u1');
    assert.deepEqual(ids(st), ['cards', 'passports']);
  });

  test('un movimiento imposible devuelve el mismo estado', () => {
    const st = emptyChecklistState('t');
    assert.equal(moveItem(st, packing, 0, 'hat', null), st, 'de otra sección');
    assert.equal(moveItem(st, packing, 0, 'cards', 'cards'), st, 'delante de sí mismo');
    assert.equal(moveItem(st, packing, 5, 'cards', null), st, 'sección que no hay');
  });

  test('esconder lo hecho se guarda en el estado', () => {
    const st = setHideDone(emptyChecklistState('t'), true);
    assert.equal(st.hideDone, true);
    assert.equal(setHideDone(st, false).hideDone, false);
  });

  test('un estado guardado sin orden se completa al cargarlo', () => {
    const old = { tripId: 't', ticks: { 'packing/-/cards': true as const }, added: {} };
    const st = normalizeChecks('t', old);
    assert.deepEqual(st.order, {});
    assert.equal(st.ticks['packing/-/cards'], true);
    assert.deepEqual(normalizeChecks('t', undefined), emptyChecklistState('t'));
  });
});
