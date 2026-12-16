/**
 * El conversor de moneda: leer lo escrito, convertir, la tabla rápida y el
 * cambio que llega de internet o se guarda en el teléfono.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseAmount,
  toHome,
  toLocal,
  formatMoney,
  plainAmount,
  quickAmounts,
  rateFromEcb,
  rateIsStale,
  readRate,
  type Rate,
} from '../src/core/money.ts';

const rate: Rate = { perHome: 36.383, date: '2026-12-16', source: 'ecb' };

describe('leer una cantidad', () => {
  test('coma o punto decimal', () => {
    assert.equal(parseAmount('1,5'), 1.5);
    assert.equal(parseAmount('1.5'), 1.5);
    assert.equal(parseAmount('12.75'), 12.75);
    assert.equal(parseAmount('0.500'), 0.5);
    assert.equal(parseAmount('.5'), 0.5);
  });

  test('separadores de miles', () => {
    assert.equal(parseAmount('1.500'), 1500);
    assert.equal(parseAmount('1,500'), 1500);
    assert.equal(parseAmount('12.345.678'), 12345678);
    assert.equal(parseAmount('1,234.50'), 1234.5);
    assert.equal(parseAmount('1.234,50'), 1234.5);
  });

  test('símbolos y espacios no estorban; sin cifras no hay cantidad', () => {
    assert.equal(parseAmount('฿ 200'), 200);
    assert.equal(parseAmount('€13'), 13);
    assert.equal(parseAmount(''), null);
    assert.equal(parseAmount('abc'), null);
  });
});

describe('convertir', () => {
  test('ida y vuelta', () => {
    assert.ok(Math.abs(toHome(1000, rate) - 27.485) < 0.001);
    assert.ok(Math.abs(toLocal(10, rate) - 363.83) < 0.001);
  });

  test('el campo de enfrente: baht sin decimales, euros con dos como mucho', () => {
    assert.equal(plainAmount(toLocal(10, rate), 'THB', rate), '364');
    assert.equal(plainAmount(toHome(1000, rate), 'EUR', rate), '27.49');
    assert.equal(plainAmount(toHome(3638.3, rate), 'EUR', rate), '100');
  });

  test('para leer: símbolo corto y céntimos sólo cuando cuentan', () => {
    assert.equal(formatMoney(1000, 'THB', rate), '฿1,000');
    assert.equal(formatMoney(27.485, 'EUR'), '€27.49');
    assert.equal(formatMoney(274.85, 'EUR'), '€275');
    assert.equal(formatMoney(36.383, 'THB'), '฿36.38');
  });
});

describe('la tabla rápida', () => {
  test('con el baht salen los billetes de siempre', () => {
    assert.deepEqual(quickAmounts(rate), [20, 50, 100, 200, 500, 1000, 2000]);
  });

  test('con una moneda cercana al euro', () => {
    assert.deepEqual(quickAmounts({ perHome: 1.08, date: '2026-12-16', source: 'ecb' }), [1, 2, 5, 10, 20, 50]);
  });
});

describe('el cambio', () => {
  test('la respuesta del servicio del BCE', () => {
    assert.deepEqual(rateFromEcb({ amount: 1, base: 'EUR', date: '2026-12-16', rates: { THB: 36.383 } }, 'THB'), rate);
    assert.equal(rateFromEcb({ date: '2026-12-16', rates: {} }, 'THB'), null);
    assert.equal(rateFromEcb({ date: 'ayer', rates: { THB: 36 } }, 'THB'), null);
    assert.equal(rateFromEcb({ date: '2026-12-16', rates: { THB: -1 } }, 'THB'), null);
    assert.equal(rateFromEcb(null, 'THB'), null);
  });

  test('cuándo pedir uno nuevo', () => {
    assert.equal(rateIsStale(null, '2026-12-16'), true);
    assert.equal(rateIsStale(rate, '2026-12-17'), false);
    // Un fin de semana sin cambio nuevo del BCE no lo hace viejo del todo, pero sí se vuelve a pedir.
    assert.equal(rateIsStale(rate, '2026-12-18'), true);
    // El escrito a mano no se pisa solo.
    assert.equal(rateIsStale({ ...rate, source: 'manual', date: '2026-01-01' }, '2026-12-18'), false);
  });

  test('lo guardado en el teléfono se comprueba al leerlo', () => {
    assert.deepEqual(readRate(JSON.stringify(rate)), rate);
    assert.equal(readRate(null), null);
    assert.equal(readRate('{roto'), null);
    assert.equal(readRate(JSON.stringify({ perHome: 0, date: '2026-12-16', source: 'ecb' })), null);
  });
});
