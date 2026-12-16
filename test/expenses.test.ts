/**
 * Los gastos: apuntar, quitar, los totales y la agrupación por día.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { addExpense, removeExpense, totals, expenseDays, normalizeExpenses, emptyExpenses, type Expense } from '../src/core/expenses.ts';

const e = (id: string, date: string, time: string, local: number, what = ''): Expense => ({
  id,
  date,
  time,
  what,
  local,
  home: local / 36,
});

describe('gastos', () => {
  test('apuntar y quitar', () => {
    let s = emptyExpenses('t');
    s = addExpense(s, e('a', '2026-12-19', '10:00', 360, '  Taxi '));
    s = addExpense(s, e('b', '2026-12-19', '13:00', 0));
    assert.equal(s.items.length, 1, 'una cantidad de cero no se apunta');
    assert.equal(s.items[0].what, 'Taxi');
    assert.equal(removeExpense(s, 'a').items.length, 0);
  });

  test('totales en las dos monedas', () => {
    const t = totals([e('a', '2026-12-19', '10:00', 360), e('b', '2026-12-20', '09:00', 720)]);
    assert.equal(t.local, 1080);
    assert.equal(t.home, 30);
  });

  test('por día, lo más reciente arriba', () => {
    const days = expenseDays([
      e('a', '2026-12-19', '10:00', 100),
      e('b', '2026-12-20', '09:00', 200),
      e('c', '2026-12-19', '18:30', 300),
      e('d', '2026-12-19', '18:30', 50),
    ]);
    assert.deepEqual(days.map((d) => d.date), ['2026-12-20', '2026-12-19']);
    assert.deepEqual(days[1].items.map((x) => x.id), ['d', 'c', 'a']);
    assert.equal(days[1].local, 450);
  });

  test('lo guardado se comprueba al leerlo', () => {
    assert.deepEqual(normalizeExpenses('t', undefined), emptyExpenses('t'));
    const s = normalizeExpenses('t', { items: [e('a', '2026-12-19', '10:00', 100), { id: 'roto' }] });
    assert.deepEqual(s.items.map((x) => x.id), ['a']);
  });
});
