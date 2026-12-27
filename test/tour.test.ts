import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { arrive, leave, loadRun, newRun, progress, question, restore, skip, suggestSkip, undo } from '../src/tour/run.ts';
import { ART } from '../src/tour/art.ts';
import { nearest, standingAt, toMap, whereInTour } from '../src/tour/place.ts';
import { diaryText } from '../src/tour/report.ts';
import { audiosOf, clock, findHotel, parseRoute, pickLang, type Hotel, type Tour } from '../src/tour/model.ts';

const web = new URL('../web/tour/', import.meta.url);
const load = <T>(path: string): T => JSON.parse(readFileSync(new URL(path, web), 'utf8')) as T;
const hotels = load<Record<string, Hotel>>('data/hotels.json');

test('el QR sólo abre hoteles que existen y siguen activos', () => {
  assert.equal(findHotel(hotels, 'hotel-demo')?.name, 'Hotel Demo');
  for (const code of ['hotel-demo-ended', 'otro', 'constructor', '', null]) assert.equal(findHotel(hotels, code), null);
});

test('una parada que no existe lleva al plan', () => {
  assert.deepEqual(parseRoute('#/stop/setas', ['setas']), { name: 'stop', id: 'setas' });
  assert.deepEqual(parseRoute('#/stop/otra', ['setas']), { name: 'plan' });
  assert.deepEqual(parseRoute('', ['setas']), { name: 'welcome' });
});

test('el idioma sale del teléfono, y si no lo hay, inglés', () => {
  assert.equal(pickLang(null, ['es-MX', 'en']), 'es');
  assert.equal(pickLang(null, ['de-DE', 'fr']), 'en');
  assert.equal(pickLang('es', ['en-GB']), 'es');
  assert.equal(clock(65), '1:05');
});

test('cada recorrido tiene todos sus audios, tal como los anuncia', () => {
  for (const h of Object.values(hotels)) {
    const tour = load<Tour>(`data/${h.tour}.json`);
    for (const lang of ['es', 'en'] as const) {
      assert.equal(audiosOf(tour, lang).length, tour.stops.filter((x) => x.kind !== 'break').length);
      for (const a of audiosOf(tour, lang)) {
        const data = readFileSync(new URL(`audio/${a.file}`, web));
        assert.equal(data.length, a.bytes);
        assert.equal(createHash('sha256').update(data).digest('hex').slice(0, 8), a.v);
      }
    }
  }
});

/* ---------- el reloj ---------- */

const demo = load<Tour>('data/seville-demo.json');
const T0 = new Date(2030, 0, 1, 10, 0).getTime();
const min = (n: number): number => T0 + n * 60_000;
const at = (run: Parameters<typeof progress>[1], m: number) => progress(demo, run, 5, min(m));
const delay = (run: Parameters<typeof progress>[1], m: number): number => at(run, m).delay / 60_000;

test('cada opción dura lo que dice, y todos los paseos están medidos', () => {
  for (const o of demo.options) {
    const p = at(newRun(o.hours, T0), 0);
    assert.ok(Math.abs((p.end - T0) / 60_000 - o.hours * 60) <= 10, `${o.hours} h`);
    for (const a of o.steps) for (const b of o.steps) if (a !== b) assert.equal(typeof demo.walks[a.stop][b.stop], 'number');
  }
});

test('a la hora mientras se cumple el plan; el retraso crece al pasarse', () => {
  let r = newRun(4, T0);
  assert.equal(delay(r, 3), 0);
  assert.equal(delay(r, 15), 10); // debía llegar en el minuto 5
  r = arrive(demo, r, 'giralda', min(5));
  assert.equal(delay(r, 60), 0);
  assert.equal(delay(r, 85), 20); // debía salir en el 65
  assert.equal(delay(leave(r, min(45)), 45), -20);
});

test('con retraso propone saltarse algo, y saltárselo lo recupera', () => {
  const r = arrive(demo, newRun(8, T0), 'giralda', min(5));
  assert.equal(suggestSkip(demo, r, 5, min(65)), null);
  const offer = suggestSkip(demo, r, 5, min(105))!;
  const after = skip(r, offer.stop);
  assert.ok(Math.abs(delay(after, 105)) < 40);
  assert.equal(delay(r, 105) - delay(after, 105), offer.saves / 60_000);
  assert.equal(delay(restore(after, offer.stop), 105), 40);
});

test('ir a otra parada reordena el plan sin perder ninguna', () => {
  let r = arrive(demo, newRun(4, T0), 'giralda', min(5));
  r = arrive(demo, r, 'santa-cruz', min(40));
  assert.deepEqual(at(r, 40).rows.map((x) => x.step.stop), ['giralda', 'santa-cruz', 'alcazar', 'plaza-espana']);
  assert.deepEqual(r.skipped, []);
  // No avisó al salir: se cuenta que salió lo que se tarda en venir (5 min).
  assert.equal(r.log.giralda.leave, min(35));
  assert.equal(undo(r).log['santa-cruz'], undefined);
  assert.equal(at(undo(r), 40).rows[1].step.stop, 'alcazar');
});

test('pregunta por el GPS o por la hora, y no insiste', () => {
  const r = newRun(4, T0);
  const ask = (m: number, seen: { near?: string; tracking?: boolean; no?: boolean } = {}) =>
    question(at(r, m), min(m), { near: seen.near ?? null, tracking: !!seen.tracking, snoozed: () => !!seen.no });
  assert.equal(ask(5), null);
  assert.deepEqual(ask(10), { stop: 'giralda', why: 'time' });
  assert.equal(ask(10, { tracking: true }), null); // el GPS dice que aún no está
  assert.equal(ask(10, { no: true }), null);
  assert.deepEqual(ask(3, { near: 'alcazar', tracking: true }), { stop: 'alcazar', why: 'gps' });
  const here = arrive(demo, r, 'giralda', min(5));
  assert.equal(question(at(here, 200), min(200), { near: 'giralda', tracking: true, snoozed: () => false }), null);
});

test('acaba al salir de la última, y lo guardado caduca', () => {
  let r = newRun(4, T0);
  for (const s of demo.options[0].steps) r = leave(arrive(demo, r, s.stop, min(10)), min(20));
  assert.equal(at(r, 500).done, true);
  assert.deepEqual(loadRun(demo, JSON.stringify(r), min(60)), JSON.parse(JSON.stringify(r)));
  assert.equal(loadRun(demo, JSON.stringify(r), min(19 * 60)), null);
  assert.equal(loadRun(demo, '{mal', min(1)), null);
});

/* ---------- el mapa y la ubicación ---------- */

test('cada parada tiene dibujo, y estar en ella cae en su dibujo', () => {
  for (const s of demo.stops) {
    assert.ok(ART[s.id], s.id);
    if (s.kind === 'break') continue;
    const [x, y] = toMap(demo, s.coords);
    assert.ok(Math.hypot(x - s.map[0], y - s.map[1]) <= 2, s.id);
  }
});

test('la ubicación se sitúa en su tramo del plan', () => {
  const ids = ['giralda', 'alcazar', 'santa-cruz', 'plaza-espana'];
  const stop = (id: string) => demo.stops.find((s) => s.id === id)!.coords;
  assert.equal(whereInTour(demo, ids, stop('alcazar'))!.before, 'santa-cruz');
  assert.equal(whereInTour(demo, ids, stop('plaza-espana'))!.before, null);
  const [a, b] = [stop('santa-cruz'), stop('plaza-espana')];
  assert.equal(whereInTour(demo, ids, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])!.before, 'plaza-espana');
  assert.equal(whereInTour(demo, ids, [40.4168, -3.7038])!.far, true);
  assert.equal(nearest(demo, ids, stop('giralda')).metres, 0);
});

/* ---------- Triana en 30 minutos ---------- */

const triana = load<Tour>('data/triana-express.json');

test('el paseo de Triana dura media hora y tiene dibujos y paseos para todo', () => {
  const p = progress(triana, newRun(0.5, T0), 0, T0);
  assert.equal((p.end - T0) / 60_000, 30);
  for (const s of triana.stops) {
    assert.ok(ART[s.id], s.id);
    const [x, y] = toMap(triana, s.coords);
    assert.ok(Math.hypot(x - s.map[0], y - s.map[1]) <= 2, s.id);
    for (const o of triana.stops) if (o !== s) assert.equal(typeof triana.walks[s.id][o.id], 'number');
    // Queda tiempo para mirar: el audio no llena la parada entera más que en la salida.
    if (s.id !== 'plaza-cuba') for (const l of ['es', 'en'] as const) {
      assert.ok(s.audio![l].seconds < triana.options[0].steps.find((x) => x.stop === s.id)!.stay * 60, `${s.id} ${l}`);
    }
  }
});

test('entre dos paradas cercanas no se da por hecho que está en una', () => {
  const ids = triana.stops.map((s) => s.id);
  const c = (id: string) => triana.stops.find((s) => s.id === id)!.coords;
  for (const id of ids) assert.equal(standingAt(triana, ids, c(id), 20), id);
  const [a, b] = [c('santa-ana'), c('marineros')];
  const between = (k: number): [number, number] => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  assert.equal(standingAt(triana, ids, between(0.2), 40), 'santa-ana');
  assert.equal(standingAt(triana, ids, between(0.85), 40), 'marineros');
  // A 60 m de una, a 100 m se diría que está en las dos.
  assert.equal(standingAt(triana, ids, [a[0] - 0.0009, a[1] - 0.0009], 60), null);
});

test('las notas de la prueba salen primero, con su hora', () => {
  const text = diaryText([{ t: T0, kind: 'AT', text: 'x' }, { t: T0, kind: 'NOTE', text: 'no me ha preguntado' }], 'triana');
  assert.match(text, /^triana\n\nNOTES \(1\)\n01-01 10:00:00  NOTE: no me ha preguntado\n\nLOG/);
});
