/**
 * El itinerario de la pantalla del viaje va por etapas: las estancias seguidas
 * en la misma zona son una sola, y cada día sale en una etapa y sólo en una.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { Day, Stay, TripPayload } from '../src/model/types.ts';
import type { AppState } from '../src/ui/state.ts';
import { tripStages, tripScreen, dayScreen, bookingsScreen } from '../src/ui/screens.ts';

const stay = (id: string, area: string, from: string, to: string): Stay =>
  ({ id, name: `Hotel ${id}`, area, from, to }) as Stay;
const day = (id: string, date: string, s: string | null): Day =>
  ({ id, date, stay: s, title: { en: id }, waypoints: [] }) as unknown as Day;

const plan = {
  title: { en: 'Test' },
  startDate: '2030-03-07',
  endDate: '2030-03-14',
  primaryLanguage: 'en',
  languages: ['en'],
  currency: 'THB',
  places: {},
  bookings: [],
  stays: [
    stay('a', 'North', '2030-03-07', '2030-03-08'),
    stay('b1', 'Hills', '2030-03-09', '2030-03-11'),
    stay('lodge', 'Hills', '2030-03-11', '2030-03-12'),
    stay('b2', 'Hills', '2030-03-12', '2030-03-13'),
    stay('c', 'Coast', '2030-03-13', '2030-03-14'),
  ],
  days: [
    day('d0', '2030-03-07', 'a'),
    day('d1', '2030-03-08', null),
    day('d2', '2030-03-09', 'b1'),
    day('d3', '2030-03-10', 'b1'),
    day('d4', '2030-03-11', 'lodge'),
    day('d5', '2030-03-12', 'b2'),
    day('d6', '2030-03-13', 'c'),
    day('d7', '2030-03-14', null),
  ],
} as unknown as TripPayload;

describe('etapas del viaje', () => {
  test('las estancias seguidas en la misma zona son una etapa', () => {
    const stages = tripStages(plan);
    assert.deepEqual(
      stages.map((s) => [s.area, s.from, s.to, s.stays.length]),
      [
        ['North', '2030-03-07', '2030-03-08', 1],
        ['Hills', '2030-03-09', '2030-03-13', 3],
        ['Coast', '2030-03-13', '2030-03-14', 1],
      ],
    );
  });

  test('cada día sale en una sola etapa; los de vuelo, en la del día anterior', () => {
    const stages = tripStages(plan);
    assert.deepEqual(
      stages.map((s) => s.days.map((d) => d.id)),
      [['d0', 'd1'], ['d2', 'd3', 'd4', 'd5'], ['d6', 'd7']],
    );
  });

  test('la pantalla del viaje: los tres accesos y el itinerario, sin «Where we stay»', () => {
    const state = { route: { name: 'trip', tripId: 't' }, plan, storage: { installed: true }, clock: { date: '2030-03--9' } } as unknown as AppState;
    const html = tripScreen(state);
    assert.ok(!html.includes('Where we stay'));
    assert.ok(html.includes('<h2>Itinerary</h2>'));
    assert.match(html, /class="hub">.*Money.*Bookings/s);
    assert.equal((html.match(/<section class="stage"/g) ?? []).length, 3);
    assert.ok(!html.includes('<details'), 'el itinerario va desplegado');
  });

  test('el itinerario enseña todos los días, con lo pasado y hoy marcados', () => {
    const state = { route: { name: 'trip', tripId: 't' }, plan, storage: { installed: true }, clock: { date: '2030-03-10' } } as unknown as AppState;
    const html = tripScreen(state);
    assert.equal((html.match(/<li class="(past|is-today|next)">/g) ?? []).length, 8);
    assert.equal((html.match(/<li class="past">/g) ?? []).length, 3);
    assert.equal((html.match(/<li class="is-today">/g) ?? []).length, 1);
    assert.match(html, /<li class="is-today">.*?<span class="tag">Today<\/span>d3/s);
  });

  test('las reservas de un día llevan a todas las reservas', () => {
    const state = {
      route: { name: 'day', tripId: 't', dayId: 'd2', tab: 'bookings' },
      plan,
      storage: { installed: true },
      clock: {},
    } as unknown as AppState;
    assert.match(dayScreen(state), /href="#\/trip\/t\/bookings"[^>]*>.*All bookings/s);
  });

  test('«All bookings» esconde lo ya pasado y un botón lo enseña', () => {
    const at = (showPast: boolean) =>
      bookingsScreen({
        route: { name: 'bookings', tripId: 't' },
        plan,
        storage: { installed: true },
        clock: { date: '2030-03-12' },
        showPast,
      } as unknown as AppState);
    // Pasadas: las estancias que acaban el 8 y el 11; la que se deja hoy, el 12, sigue.
    const hidden = at(false);
    assert.match(hidden, /2 past · 3 to come/);
    assert.match(hidden, /Show past · 2/);
    assert.ok(!hidden.includes('Hotel a<'));
    const all = at(true);
    assert.match(all, /Hide past/);
    assert.equal((all.match(/class="bk-past"/g) ?? []).length, 2);
  });
});

/* Las páginas de detalle: arriba lo de actuar, abajo los pliegues en un orden fijo. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { TripFile } from '../src/model/types.ts';
import { stopScreen, placeScreen, hotelScreen } from '../src/ui/screens.ts';

const sevilla: TripFile = JSON.parse(
  readFileSync(fileURLToPath(new URL('../Prep Docs/sevilla-test.trip.json', import.meta.url)), 'utf8'),
);
const ORDER = ['Audio guide', 'Getting around', 'The story', 'More photos', 'Tips and tricks', 'Good to know', 'Nearby'];
const folds = (html: string) => [...html.matchAll(/<span class="st">([^<]+?)(?: <span|<\/span>)/g)].map((m) => m[1]);

describe('páginas de detalle', () => {
  const plan = sevilla.payload;
  const tripId = sevilla.tripId;
  const st = (route: AppState['route']) =>
    ({ route, plan, storage: { installed: true }, clock: {}, audioFiles: new Set(), audioNow: null }) as unknown as AppState;

  test('parada, sitio y hotel: las secciones plegadas siempre en el mismo orden', () => {
    const pages: string[] = [];
    for (const day of plan.days) {
      for (const w of day.waypoints) {
        pages.push(stopScreen(st({ name: 'stop', tripId, dayId: day.id, waypointId: w.id })));
        pages.push(placeScreen(st({ name: 'place', tripId, dayId: day.id, placeId: w.place })));
      }
    }
    for (const stay of plan.stays) pages.push(hotelScreen(st({ name: 'hotel', tripId, stayId: stay.id })));
    let seen = 0;
    for (const html of pages) {
      const titles = folds(html);
      seen += titles.length;
      const idx = titles.map((t) => ORDER.indexOf(t));
      assert.ok(idx.every((i) => i >= 0), `sección desconocida: ${titles.join(', ')}`);
      assert.deepEqual(idx, [...idx].sort((a, b) => a - b), `fuera de orden: ${titles.join(', ')}`);
      assert.ok(!/<details class="sect" open/.test(html), 'todo empieza plegado');
    }
    assert.ok(seen > 0, 'el ejemplo tiene secciones plegadas');
  });
});
