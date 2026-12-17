/**
 * Los gastos: apuntar, quitar, los totales y la agrupación por día.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { addExpense, removeExpense, updateExpense, totals, expenseDays, normalizeExpenses, emptyExpenses, type Expense } from '../src/core/expenses.ts';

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
  test('cambiar un gasto: concepto, día y cantidad, con su cambio de entonces', () => {
    let s = addExpense(emptyExpenses('t'), { id: 'a', date: '2026-12-19', time: '10:00', what: 'Taxi', local: 360, home: 10 });
    s = updateExpense(s, 'a', { what: ' Tuk-tuk ', date: '2026-12-18', local: 720 });
    assert.deepEqual(s.items[0], { id: 'a', date: '2026-12-18', time: '10:00', what: 'Tuk-tuk', local: 720, home: 20 });
    assert.equal(updateExpense(s, 'a', { local: 0 }), s, 'una cantidad de cero no vale');
    assert.equal(updateExpense(s, 'a', { date: 'ayer' }).items[0].date, '2026-12-18', 'una fecha mal escrita no se guarda');
    assert.equal(updateExpense(s, 'zz', { what: 'x' }), s);
  });
});
