/**
 * El diario: apuntar, cambiar, quitar, el contador de la copia y el texto que se guarda.
 */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import type { TripPayload } from '../src/model/types.ts';
import {
  addNote,
  editNote,
  removeNote,
  markBackedUp,
  notesOfDay,
  normalizeNotes,
  emptyNotes,
  journalText,
  journalFileName,
  type JournalNote,
} from '../src/core/notes.ts';

const n = (id: string, dayId: string, date: string, time: string, text: string, stop?: string): JournalNote => ({
  id,
  dayId,
  date,
  time,
  text,
  ...(stop ? { stop } : {}),
});

const plan = {
  title: { en: 'Thai trip' },
  primaryLanguage: 'en',
  stays: [{ id: 's1', area: 'Bangkok' }],
  days: [
    { id: 'd1', date: '2026-12-19', title: { en: 'Old town' }, stay: 's1', waypoints: [] },
    { id: 'd2', date: '2026-12-20', title: { en: 'Markets' }, stay: 's1', waypoints: [] },
  ],
} as unknown as TripPayload;

describe('diario', () => {
  test('apuntar, cambiar y quitar; cada cambio cuenta para la copia', () => {
    let s = emptyNotes('t');
    s = addNote(s, n('a', 'd1', '2026-12-19', '10:00', '  Hot already  '));
    s = addNote(s, n('b', 'd1', '2026-12-19', '10:05', '   '));
    assert.equal(s.items.length, 1, 'una nota en blanco no se apunta');
    assert.equal(s.items[0].text, 'Hot already');
    assert.equal(s.unsaved, 1);

    s = editNote(s, 'a', 'Very hot', '2026-12-19 11:00');
    assert.equal(s.items[0].text, 'Very hot');
    assert.equal(s.items[0].edited, '2026-12-19 11:00');
    assert.equal(editNote(s, 'a', '  ', 'x'), s, 'dejarla en blanco no la cambia');
    assert.equal(editNote(s, 'a', 'Very hot', 'x'), s, 'sin cambios no cuenta');

    s = markBackedUp(s, '2026-12-19 21:00');
    assert.equal(s.unsaved, 0);
    s = removeNote(s, 'a');
    assert.equal(s.items.length, 0);
    assert.equal(s.unsaved, 1, 'borrar también es un cambio por guardar');
    assert.equal(removeNote(s, 'zz'), s);
  });

  test('las del día, en orden de escritura', () => {
    const items = [
      n('a', 'd1', '2026-12-19', '18:00', 'late'),
      n('b', 'd2', '2026-12-20', '09:00', 'other day'),
      n('c', 'd1', '2026-12-19', '09:30', 'early'),
      n('d', 'd1', '2026-12-20', '08:00', 'written next morning'),
    ];
    assert.deepEqual(notesOfDay(items, 'd1').map((x) => x.id), ['c', 'a', 'd']);
  });

  test('lo guardado se comprueba', () => {
    const s = normalizeNotes('t', { items: [n('a', 'd1', '2026-12-19', '10:00', 'ok'), { id: 1 }, null] });
    assert.equal(s.items.length, 1);
    assert.equal(s.backedUp, null);
    assert.equal(s.unsaved, 1, 'sin contador guardado, todo cuenta como sin copiar');
    assert.deepEqual(normalizeNotes('t', undefined), emptyNotes('t'));
  });

  test('el texto de la copia: por días, con la parada y lo de días que ya no están', () => {
    const items = [
      n('a', 'd1', '2026-12-19', '10:00', 'Temple was packed', 'Wat Pho'),
      n('b', 'd1', '2026-12-20', '08:00', 'Forgot to say: great noodles'),
      n('c', 'gone', '2026-12-18', '22:00', 'From an old plan'),
    ];
    const text = journalText(plan, 'thai', items, '2026-12-20 21:00');
    assert.match(text, /^Thai trip — journal\nSaved 2026-12-20 21:00/);
    assert.match(text, /== Day 1 · Sat 19 Dec · Bangkok — Old town ==\n\n10:00 · Wat Pho\nTemple was packed/);
    assert.match(text, /Sun 20 Dec, 08:00\nForgot to say/, 'escrita otro día: lleva la fecha');
    assert.doesNotMatch(text, /Day 2/, 'un día sin notas no sale');
    assert.match(text, /== Other notes ==\n\nFri 18 Dec, 22:00\nFrom an old plan/);
  });

  test('el nombre del archivo es siempre el mismo y sin caracteres raros', () => {
    assert.equal(journalFileName(plan, 'thai'), 'Thai trip - journal.txt');
    const odd = { ...plan, title: { en: 'A/B: trip?' } } as unknown as TripPayload;
    assert.equal(journalFileName(odd, 'x'), 'A B trip - journal.txt');
  });
});
