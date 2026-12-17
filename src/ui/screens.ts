/**
 * Las pantallas. Cada una devuelve HTML; la app lo pone y engancha los eventos
 * por delegación. Sin framework: son pocas pantallas sobre un estado pequeño, y
 * el bundle se cachea entero, así que cada kilobyte se paga en el aeropuerto.
 *
 * El diseño sale de la maqueta aprobada: la pantalla del viaje con la portada y
 * las estancias; el día con tres pestañas (línea de tiempo, sitios, reservas);
 * la página del sitio con la lectura larga y las fotos repartidas; y la del
 * hotel, con la dirección en el idioma local para enseñarla al taxista.
 */

import type { TripPayload, Day, Place, Stay, Booking, Pass, PassportCopy, Note, Photo, Coords, MapBounds, Directions, AudioTrack, Localized, Checklist } from '../model/types.ts';
import type { AppState } from './state.ts';
import { routeHash, today, nowMinutes, neighbours, type Route, type DayTab, type NearbyFilter } from './state.ts';
import { computeSchedule, type Schedule } from '../core/schedule.ts';
import { formatClock, formatDuration } from '../core/time.ts';
import { isOpenAt, whyClosed, windowsFor } from '../core/hours.ts';
import { haversine, formatDistance } from '../core/geo.ts';
import { esc, pick, longDate } from '../render/day.ts';
import { storySections, readingMinutes } from '../render/story.ts';
import { summarise, sortForLibrary } from '../library/library.ts';
import { formatBytes, installHint } from '../store/install.ts';
import { verdict, type ProbeInfo, type ProbeResult } from '../spike/opfs.ts';
import { ICONS, categoryIcon, legIcon } from './icons.ts';
import { expenseDays, totals } from '../core/expenses.ts';
import { notesOfDay } from '../core/notes.ts';
import { HOME_CURRENCY, formatMoney, plainAmount, parseAmount, toHome, toLocal, quickAmounts, daysApart } from '../core/money.ts';
import { visibleLists, checkoutStay, scopeOf, tickKey, sectionsOf, progress } from '../core/checklists.ts';

const MAPS_ON = false;

/**
 * La prueba de almacenamiento de §8.4 (escribir 150 MB) ya dio su respuesta.
 * Se esconde: un toque por error gasta 150 MB de cuota junto a los datos del
 * viaje. Si ya hay un archivo de prueba escrito, el panel sale para poder borrarlo.
 */
const SPIKE_ON = false;

/** Lo pone el paso de construcción (commit y fecha); en los tests no existe. */
declare const __APP_VERSION__: string | undefined;
const APP_VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

/* ── Cromo ───────────────────────────────────────────────────────────── */

export function installBanner(state: AppState): string {
  if (state.storage.installed) return '';
  return `<div class="install"><strong>Add it to your home screen</strong>${esc(
    installHint(),
  )}</div>`;
}

const NOT_FOUND = `<p class="empty">Day not found.</p>`;

/** Categorías que no son «sitios que ver»: ya salen en la línea de tiempo o en las reservas. */
const NOT_SIGHTS = new Set(['lodging', 'transport']);

const LABELS: Record<string, string> = {
  temple: 'Temple',
  market: 'Market',
  museum: 'Museum',
  park: 'Park',
  food: 'Eat',
  viewpoint: 'Viewpoint',
  activity: 'Activity',
  beach: 'Beach',
  village: 'Village',
  lodging: 'Hotel',
  transport: 'Transport',
};
const label = (category: string | null | undefined) => LABELS[category ?? ''] ?? category ?? '';

/* ── Colores de zona ─────────────────────────────────────────────────── */

/** Un color por zona, en el orden en que se duerme en ellas. `Stay.color` manda si existe. */
const PALETTE = ['#C65D21', '#5C8A3A', '#2E6F55', '#1E8DA6', '#1C9C8A', '#8A4F9E', '#B0433E'];

function areaColor(plan: TripPayload, area: string | null | undefined): string {
  const areas: string[] = [];
  for (const st of plan.stays) {
    const a = st.area ?? st.name;
    if (!areas.includes(a)) areas.push(a);
    if (a === area && st.color) return st.color;
  }
  const i = area ? areas.indexOf(area) : -1;
  return PALETTE[(i < 0 ? 0 : i) % PALETTE.length];
}

const areaStyle = (color: string) => `style="--a:${esc(color)}"`;

/* ── Fotos ───────────────────────────────────────────────────────────── */

/** Sólo `data:` de imagen: el archivo de viaje no debe poder cargar nada de la red. */
const isPhoto = (p: Photo | null | undefined): p is Photo => !!p?.src.startsWith('data:image/');

const photosOf = (place: Place | undefined): Photo[] =>
  place ? [place.photo, ...(place.gallery ?? [])].filter(isPhoto) : [];

const firstPhoto = (place: Place | undefined): Photo | undefined => photosOf(place)[0];

/** La versión pequeña para miniaturas; si el archivo no la trae, la grande. */
const small = (p: Photo): string => (p.thumb?.startsWith('data:image/') ? p.thumb : p.src);

/** La portada del viaje: la que diga el archivo, o la del primer sitio que ver con foto (ni hotel, ni transporte, ni comida). */
function coverOf(plan: TripPayload): Photo | undefined {
  if (isPhoto(plan.cover)) return plan.cover;
  for (const day of plan.days) {
    for (const w of day.waypoints) {
      const place = plan.places[w.place];
      const category = place?.category ?? '';
      if (place && !NOT_SIGHTS.has(category) && category !== 'food' && firstPhoto(place)) return firstPhoto(place);
    }
  }
  return Object.values(plan.places).map(firstPhoto).find(Boolean);
}

/** «Sunday 20 December»: el año sobra en un viaje de tres semanas. */
function longDay(iso: string): string {
  return new Date(`${iso}T12:00:00`)
    .toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    .replace(',', '');
}

/** La primera nota que dice algo de ese día; la coletilla de «horas estimadas» va en la letra pequeña. */
function firstNote(notes: Note[] | undefined): Note | undefined {
  return (notes ?? []).find((n) => !/^Estimated times/i.test(n.text?.en ?? ''));
}

/** Foto que representa una zona: la del primer sitio con foto de esa zona. */
function areaPhoto(plan: TripPayload, area: string | null | undefined): Photo | undefined {
  return Object.values(plan.places)
    .filter((p) => area && p.area === area && !NOT_SIGHTS.has(p.category ?? ''))
    .map(firstPhoto)
    .find(Boolean);
}

/* ── Mapas ───────────────────────────────────────────────────────────── */

/** La misma proyección que usan los scripts que dibujan los mapas. */
function projector(m: MapBounds): (c: Coords) => [number, number] {
  const [s, w, n, e] = m.bounds;
  return ([lat, lon]) => [((lon - w) / (e - w)) * m.width, ((n - lat) / (n - s)) * m.height];
}

const inside = (m: MapBounds, [lat, lon]: Coords): boolean =>
  lat >= m.bounds[0] && lat <= m.bounds[2] && lon >= m.bounds[1] && lon <= m.bounds[3];

/** Dónde está una estancia: su hotel o, si no tiene coordenadas, el centro de los sitios de su zona. */
function stayCoords(plan: TripPayload, stay: Stay): Coords | null {
  const own = stay.place ? plan.places[stay.place]?.coords : null;
  if (own) return own;
  const around = Object.values(plan.places)
    .filter((p) => stay.area && p.area === stay.area && p.coords)
    .map((p) => p.coords as Coords);
  if (!around.length) return null;
  return [around.reduce((a, c) => a + c[0], 0) / around.length, around.reduce((a, c) => a + c[1], 0) / around.length];
}

/**
 * Las paradas con coordenadas de un día, por orden. Es lo que se pinta encima
 * del mapa a pie y lo que se manda a Google Maps.
 */
function dayPoints(plan: TripPayload, day: Day): { n: number; name: string; c: Coords }[] {
  const out: { n: number; name: string; c: Coords }[] = [];
  for (const w of day.waypoints) {
    const p = plan.places[w.place];
    if (!p?.coords) continue;
    // El hotel al principio y al final es el mismo punto: un número basta.
    if (out.length && out[out.length - 1].c === p.coords) continue;
    out.push({ n: out.length + 1, name: p.name, c: p.coords });
  }
  return out;
}

/** Las chinchetas numeradas y, si se ha pedido, el punto de «estás aquí». */
function mapOverlay(m: MapBounds, points: { n: number; c: Coords }[], here: Coords | null): string {
  const at = projector(m);
  const pins = points
    .filter(({ c }) => inside(m, c))
    .map(({ n, c }) => {
      const [x, y] = at(c);
      return `<g class="pin"><circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="17"/><text x="${x.toFixed(0)}" y="${y.toFixed(0)}" font-size="18">${n}</text></g>`;
    })
    .join('');
  const dot =
    here && inside(m, here)
      ? (() => {
          const [x, y] = at(here);
          return `<circle class="here-halo" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="40"/><circle class="here" cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="11"/>`;
        })()
      : '';
  return `<svg viewBox="0 0 ${m.width} ${m.height}" xmlns="http://www.w3.org/2000/svg">${pins}${dot}</svg>`;
}

/**
 * El mapa a pie del día, pequeño, con sus botones; y a pantalla completa
 * cuando se pide. Es una imagen de tamaño fijo, no un SVG: como vector, el
 * teléfono lo volvía a rasterizar con cada zoom y se quedaba sin memoria.
 */
function dayMapFigure(state: AppState, plan: TripPayload, day: Day): string {
  const m = day.map;
  // Apagado de momento: en el iPhone la app se cierra al mover el mapa, incluso
  // como imagen fija. Pendiente de encontrar la causa en el propio teléfono.
  if (!MAPS_ON || !m?.src.startsWith('data:image/')) return '';
  const points = dayPoints(plan, day);
  const here = state.position;
  const frame = `<div class="frame" style="aspect-ratio:${m.width}/${m.height}"><img src="${esc(m.src)}" alt="Map of today's walk">${mapOverlay(m, points, here)}</div>`;
  const locate = `<button class="btn ghost" data-act="locate">${ICONS.pin} Where am I</button>`;
  const full = state.mapOpen
    ? `<div class="mapfull"><div class="barf"><strong>${esc(pick(day.title, plan.primaryLanguage) ?? '')}</strong><button class="chip" data-act="map-close">Close</button></div>
        <div class="scroll">${frame}</div><div class="foot">${locate}</div></div>`
    : '';
  return `<figure class="daymap">${frame}<figcaption><button class="btn ghost" data-act="map-open">${ICONS.view} Open map</button>${locate}</figcaption></figure>${full}`;
}

/* ── Fechas ──────────────────────────────────────────────────────────── */

/** «Sat 19 Dec». Sin la coma: en una columna estrecha sobra. */
function niceDate(iso: string): string {
  return new Date(`${iso}T12:00:00`)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '');
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86_400_000);

/** «Day 3 of 23». */
function dayNumber(plan: TripPayload, day: Day): string {
  return `day ${plan.days.indexOf(day) + 1} of ${plan.days.length}`;
}

/* ── Librería (§11.1) ────────────────────────────────────────────────── */

export function libraryScreen(state: AppState): string {
  const todayIso = today(state.clock);

  if (state.plans.length === 0) {
    return `${installBanner(state)}
      <div class="bar"><h1>Trips</h1><a class="chip" href="${routeHash({ name: 'settings' })}">Settings</a></div>
      <p class="empty">No trip loaded yet.<br>Load a trip file to get started.</p>
      ${loadButton()}`;
  }

  const summaries = state.plans.map((p) => ({
    stored: p,
    summary: summarise(p.plan, { tripId: p.tripId, waypoints: {}, improvised: [], days: {} }, todayIso),
  }));

  const rows = sortForLibrary(summaries.map((s) => s.summary))
    .map((s) => {
      const stored = summaries.find((x) => x.summary.title === s.title)!.stored;
      const plan = stored.plan;
      const cover = coverOf(plan);
      const tag =
        s.status === 'active'
          ? `Day ${daysBetween(plan.startDate, todayIso) + 1} of ${plan.days.length}`
          : s.status === 'upcoming'
            ? `Starts in ${daysBetween(todayIso, plan.startDate)} days`
            : 'Finished';
      return `<li><button class="trip" data-go="${esc(routeHash({ name: 'trip', tripId: stored.tripId }))}">
        <span class="pic">${cover ? `<img src="${esc(small(cover))}" alt="">` : ''}</span>
        <span><h3>${esc(s.title)}</h3>
          <p class="meta">${esc(niceDate(plan.startDate))} → ${esc(niceDate(plan.endDate))} · ${s.days} days</p>
          <p class="tag">${esc(tag)}</p></span>
      </button></li>`;
    })
    .join('');

  return `${installBanner(state)}
    <div class="bar"><h1>Trips</h1><a class="chip" href="${routeHash({ name: 'settings' })}">Settings</a></div>
    <ul class="trips">${rows}</ul>
    ${loadButton()}`;
}

/** §9.1 — un selector de archivos: en iOS abre Archivos, que es donde cae iCloud. */
function loadButton(): string {
  return `<label class="btn ghost">Load trip file<input type="file" accept=".json,application/json" data-act="load-file" hidden></label>`;
}

/* ── Pantalla del viaje ──────────────────────────────────────────────── */

/**
 * La estancia de un día: la que dice el día o, si no dice ninguna (el día de
 * salida, un día de vuelo), la que cubre esa fecha. Así la pestaña de sitios
 * sigue enseñando la zona el día que se deja el hotel.
 */
function stayOf(plan: TripPayload, day: Day): Stay | undefined {
  return plan.stays.find((st) => st.id === day.stay) ?? plan.stays.find((st) => st.from <= day.date && day.date <= st.to);
}

/** Los días que se duermen en una estancia: por `day.stay`, o por fecha si el día no lo dice. */
function daysOfStay(plan: TripPayload, stay: Stay): Day[] {
  return plan.days.filter((d) => (d.stay ? d.stay === stay.id : stay.from <= d.date && d.date < stay.to));
}

/**
 * Los tres accesos del viaje, a lo ancho: las listas, el dinero (si la moneda
 * del viaje no es el euro) y todas las reservas.
 */
function hub(plan: TripPayload, tripId: string): string {
  const items = [
    visibleLists(plan).length ? [routeHash({ name: 'lists', tripId }), ICONS.list, 'Lists'] : null,
    plan.currency !== HOME_CURRENCY
      ? [routeHash({ name: 'money', tripId }), `<span class="sym">${esc(symbolOf(plan.currency))}</span>`, 'Money']
      : null,
    [routeHash({ name: 'bookings', tripId }), ICONS.ticket, 'Bookings'],
  ].filter((x): x is string[] => x !== null);
  return `<nav class="hub">${items
    .map(([href, icon, text]) => `<a href="${esc(href)}">${icon}<span>${text}</span></a>`)
    .join('')}</nav>`;
}

interface Stage {
  area: string;
  from: string;
  to: string;
  stays: Stay[];
  days: Day[];
}

/**
 * El viaje por etapas: estancias seguidas en la misma zona van juntas. Un día
 * sin estancia (un día de vuelo) se queda en la etapa del día anterior, y los
 * días antes de la primera estancia, en la primera.
 */
export function tripStages(plan: TripPayload): Stage[] {
  const out: Stage[] = [];
  const stays = [...plan.stays].sort((a, b) => a.from.localeCompare(b.from));
  for (const stay of stays) {
    const area = stay.area ?? stay.name;
    const last = out[out.length - 1];
    if (last && last.area === area) {
      last.stays.push(stay);
      last.to = stay.to;
    } else out.push({ area, from: stay.from, to: stay.to, stays: [stay], days: [] });
  }
  if (!out.length) return out;
  let current = out[0];
  for (const day of plan.days) {
    const own =
      out.find((s) => s.stays.some((st) => st.id === day.stay)) ??
      (day.stay ? undefined : out.find((s) => s.stays.some((st) => st.from <= day.date && day.date < st.to)));
    if (own) current = own;
    current.days.push(day);
  }
  return out;
}

/** La foto de una etapa: un sitio de la zona, si no el hotel, si no cualquier cosa de la zona con foto. */
function stagePhoto(plan: TripPayload, stage: Stage): Photo | undefined {
  return (
    areaPhoto(plan, stage.area) ??
    stage.stays.map((st) => firstPhoto(st.place ? plan.places[st.place] : undefined)).find(Boolean) ??
    Object.values(plan.places)
      .filter((p) => p.area === stage.area)
      .map(firstPhoto)
      .find(Boolean)
  );
}

export function tripScreen(state: AppState): string {
  const plan = state.plan;
  if (!plan) return `<p class="empty">Trip not found.</p>`;
  const todayIso = today(state.clock);
  const tripId = state.route.name === 'trip' ? state.route.tripId : '';
  const lang = plan.primaryLanguage;
  const cover = coverOf(plan);

  // La tarjeta de arriba: el día en curso; antes del viaje, la cuenta atrás.
  // Después del viaje no hay tarjeta.
  const todayDay = plan.days.find((d) => d.date === todayIso);
  const todayStay = todayDay && plan.stays.find((st) => st.id === todayDay.stay);
  const first = plan.days[0];
  const left = daysBetween(todayIso, plan.startDate);
  const todayCard = todayDay
    ? `<button class="today" ${areaStyle(areaColor(plan, todayStay?.area))} data-go="${esc(
        routeHash({ name: 'day', tripId, dayId: todayDay.id, tab: 'timeline' }),
      )}">
        <span><p class="eyebrow a">Today · ${esc(dayNumber(plan, todayDay))}${todayStay?.area ? ` · ${esc(todayStay.area)}` : ''}</p>
        <h3>${esc(pick(todayDay.title, lang) ?? todayDay.id)}</h3>
        <p class="meta">${esc(longDay(todayDay.date))}${todayDay.startTime ? ` · starts at ${esc(todayDay.startTime)}` : ''}</p></span>
        <span class="go">${ICONS.chev}</span></button>`
    : first && todayIso < plan.startDate
      ? `<div class="today count" ${areaStyle(areaColor(plan, stayOf(plan, first)?.area))}>
        <span><p class="eyebrow a">Countdown</p>
        <h3>${esc(longDay(plan.startDate))}</h3>
        <p class="meta">${esc(pick(first.title, lang) ?? first.id)}</p></span>
        <span class="num"><b>${left}</b>day${left === 1 ? '' : 's'}</span></div>`
      : '';

  // El itinerario va por etapas: las estancias seguidas en la misma zona son
  // una sola (una noche en otro alojamiento de la misma zona no la parte). El
  // hotel es un dato de la etapa, no lo que la nombra.
  const stages = tripStages(plan)
    .map((stage, i) => {
      const color = areaColor(plan, stage.area);
      const photo = stagePhoto(plan, stage);
      const nights = stage.stays.reduce((n, st) => n + Math.max(0, daysBetween(st.from, st.to)), 0);
      // Cada hotel una vez, con enlace a su página.
      const hotels = stage.stays
        .filter((st, k, all) => all.findIndex((o) => o.name === st.name) === k)
        .map((st) => `<a href="${esc(routeHash({ name: 'hotel', tripId, stayId: st.id }))}">${esc(st.name)}</a>`)
        .join(' · ');
      const leg = (plan.bookings ?? []).find(
        (b) => b.date === stage.to && (b.kind === 'flight' || b.kind === 'transfer'),
      );
      // Una línea de tiempo de todo el viaje: lo pasado, en color; hoy, marcado.
      const rows = stage.days
        .map((d) => {
          const when = d.date < todayIso ? 'past' : d.date === todayIso ? 'is-today' : 'next';
          return `<li class="${when}"><a href="${esc(routeHash({ name: 'day', tripId, dayId: d.id, tab: 'timeline' }))}"><span class="d">${esc(
            niceDate(d.date).replace(/ \w+$/, ''),
          )}</span><span class="t">${when === 'is-today' ? '<span class="tag">Today</span>' : ''}${esc(
            pick(d.title, lang) ?? d.id,
          )}</span></a></li>`;
        })
        .join('');
      return `<section class="stage" ${areaStyle(color)}>
        <div class="stay">
          <span class="pic">${
            photo ? `<img src="${esc(small(photo))}" alt="">` : `<span class="none">${ICONS.pin}</span>`
          }<span class="n">${i + 1}</span></span>
          <span><h3>${esc(stage.area)}</h3>
            <p class="meta">${nights} night${nights === 1 ? '' : 's'} · ${esc(niceDate(stage.from))} → ${esc(niceDate(stage.to))}</p>
            <p class="meta hotel">${ICONS.bed}<span>${hotels}</span></p></span>
        </div>
        <ul class="days">${rows}</ul>
      </section>
      ${
        leg
          ? `<div class="leg"><span class="chip">${legIcon(leg.kind, pick(leg.title, lang) ?? '')} ${esc(
              (pick(leg.title, lang) ?? '').split(' · ')[0],
            )}</span></div>`
          : ''
      }`;
    })
    .join('');
  const stageCount = tripStages(plan).length;

  return `${installBanner(state)}
    <div class="cover">${cover ? `<img src="${esc(cover.src)}" alt="">` : ''}<div class="shade"></div>
      ${backLink('#/', 'Trips')}
      <div class="text"><p class="eyebrow">${esc(niceDate(plan.startDate))} – ${esc(niceDate(plan.endDate))}</p>
        <h1>${esc(pick(plan.title, lang) ?? tripId)}</h1>
        <p class="meta">${plan.days.length} days · ${stageCount} stage${stageCount === 1 ? '' : 's'}</p></div></div>
    ${todayCard}
    ${hub(plan, tripId)}
    <div class="section"><h2>Itinerary</h2></div>
    <div class="stays">${stages}</div>`;
}

/* ── Día ─────────────────────────────────────────────────────────────── */

const DAY_TABS: ReadonlyArray<readonly [DayTab, string]> = [
  ['timeline', 'Timeline'],
  ['places', 'Places'],
  ['bookings', 'Bookings'],
];

/**
 * El día tiene tres vistas: la línea de tiempo, los sitios y las reservas.
 *
 * En la línea de tiempo sólo va lo que hace falta para actuar en la próxima
 * hora: cuándo, dónde y el plazo que manda. El resto vive en la página de cada
 * parada, a un toque. No se marca nada: la línea de «ahora» la mueve el reloj.
 */
export function dayScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'day') return NOT_FOUND;
  const day = plan.days.find((d) => d.id === route.dayId);
  if (!day) return NOT_FOUND;

  const lang = plan.primaryLanguage;
  const stay = stayOf(plan, day);
  const tabs = DAY_TABS.map(
    ([tab, text]) =>
      `<button data-swap="${esc(routeHash({ ...route, tab }))}" aria-pressed="${route.tab === tab}">${text}</button>`,
  ).join('');

  const body =
    route.tab === 'places'
      ? placesBody(state, plan, route.tripId, day)
      : route.tab === 'bookings'
        ? bookingsBody(plan, route.tripId, day)
        : timelineBody(state, plan, route.tripId, day);

  return `<div class="screen" ${areaStyle(areaColor(plan, stay?.area))}>${installBanner(state)}
    <div class="bar day">${backLink(routeHash({ name: 'trip', tripId: route.tripId }), pick(plan.title, lang) ?? 'Trip')}${whereLabel(
      plan,
      day,
      stay?.area,
    )}${pager(plan, route)}</div>
    <p class="eyebrow a">${esc(longDay(day.date))}${stay?.area ? ` · ${esc(stay.area)}` : ''} · ${esc(dayNumber(plan, day))}</p>
    <div class="dayhead"><h1>${esc(pick(day.title, lang) ?? day.id)}</h1>
      <button class="jot" data-act="note-open" data-day="${esc(day.id)}" aria-label="Write a note">${ICONS.pen}</button></div>
    <div class="tabs">${tabs}</div>
    ${body}</div>`;
}

/**
 * El botón de volver: un enlace a la pantalla madre. Cuando hay una pantalla
 * anterior en el historial, la app lo convierte en «atrás» de verdad (app.ts),
 * y así se vuelve a la misma posición; sin historial (la app abierta directa
 * en una parada) sigue el enlace.
 */
function backLink(href: string, label: string): string {
  // `short` sólo se ve al bajar por un día, cuando el nombre largo se pliega:
  // una flecha sola parece «izquierda», no «volver».
  return `<a class="back glass" href="${esc(href)}">${ICONS.back}<span class="lbl">${esc(label)}</span><span class="short">Back</span></a>`;
}

/**
 * La etiqueta que flota al bajar por un día o una parada: qué día es y dónde
 * se está, para no confundirse de día leyendo. Tocarla sube arriba.
 */
function whereLabel(plan: TripPayload, day: Day, area: string | null | undefined): string {
  // La fecha manda, grande y oscura: es lo que se busca al mirar arriba.
  const sub = [`Day ${plan.days.indexOf(day) + 1}`, area].filter(Boolean).join(' · ');
  return `<button class="where glass" data-act="top"><span class="a">${esc(niceDate(day.date))}</span><span class="d">${esc(sub)}</span></button>`;
}

/** Radio y tope de la lista de «cerca de aquí» de un sitio. */
const NEARBY_RADIUS_M = 3000;
const NEARBY_MAX = 6;

/**
 * Lo que hay cerca de un sitio, en línea recta y por distancia: ver y hacer
 * por un lado, comer y beber por otro. Sin coordenadas no hay lista.
 */
function nearbySection(plan: TripPayload, tripId: string, day: Day, place: Place): string {
  const from = place.coords;
  if (!from) return '';
  const lang = plan.primaryLanguage;
  const rows = Object.values(plan.places)
    .filter((pl) => pl.id !== place.id && pl.coords && !NOT_SIGHTS.has(pl.category ?? ''))
    .map((pl) => ({ pl, away: haversine(from, pl.coords!) }))
    .filter((x) => x.away <= NEARBY_RADIUS_M)
    .sort((a, b) => a.away - b.away);
  const list = (kind: 'see' | 'eat') =>
    rows
      .filter((x) => (x.pl.category === 'food' ? 'eat' : 'see') === kind)
      .slice(0, NEARBY_MAX)
      .map((x) => spot(plan, tripId, day, x.pl, [`${formatDistance(x.away)} away`, pick(x.pl.deep, lang) ?? ''].filter(Boolean).join(' · ')))
      .join('');
  const see = list('see');
  const eat = list('eat');
  if (!see && !eat) return '';

  // El hotel de ese día, como referencia, si no es el sitio mismo.
  const stay = stayOf(plan, day);
  const hotel = stay?.place && stay.place !== place.id ? plan.places[stay.place] : undefined;
  const hotelAway = hotel?.coords ? formatDistance(haversine(from, hotel.coords)) : null;

  const count = (see.match(/<li/g) ?? []).length + (eat.match(/<li/g) ?? []).length;
  return fold(
    'Nearby',
    `${see ? `<p class="group">See &amp; do</p><ul class="spots">${see}</ul>` : ''}
    ${eat ? `<p class="group">Eat &amp; drink</p><ul class="spots">${eat}</ul>` : ''}`,
    { count, sum: hotelAway ? `In a straight line · hotel ${hotelAway}` : 'In a straight line' },
  );
}

/** Las flechas de anterior y siguiente. Hacen lo mismo que deslizar el dedo. */
function pager(plan: TripPayload, route: Route): string {
  const { prev, next } = neighbours(plan, route);
  const arrow = (to: Route | null, glyph: string, text: string) =>
    to
      ? `<button class="chip glass" data-swap="${esc(routeHash(to))}" aria-label="${text}">${glyph}</button>`
      : `<span class="chip glass off" aria-hidden="true">${glyph}</span>`;
  return `<div class="arrows">${arrow(prev, ICONS.back, 'Previous')}${arrow(next, ICONS.chev, 'Next')}</div>`;
}

type Stop = Schedule['stops'][number];

/* ── Línea de tiempo ─────────────────────────────────────────────────── */

function timelineBody(state: AppState, plan: TripPayload, tripId: string, day: Day): string {
  // El reloj sólo dice algo el día en cuestión: mirar el 23 de diciembre desde
  // octubre no es ir seis horas tarde.
  const now = day.date === today(state.clock) ? nowMinutes(state.clock) : null;
  const intro = pick(day.intro, plan.primaryLanguage);
  const schedule = computeSchedule(day);

  const rows: string[] = [];
  let nowShown = now === null;
  for (const stop of schedule.stops) {
    if (!nowShown && stop.arrive > now!) {
      rows.push(nowLine(now!));
      nowShown = true;
    }
    rows.push(stopRow(plan, tripId, day, stop, now));
  }
  if (!nowShown && schedule.stops.length) rows.push(nowLine(now!));

  return `${intro ? clamped(intro, 'intro') : ''}
    ${dayMapFigure(state, plan, day)}
    ${deadlinePanel(plan, day, schedule, now)}
    ${dayAudio(state, plan, day)}
    ${rows.length ? `<ul class="tl">${rows.join('')}</ul>` : '<p class="empty">Nothing planned yet.</p>'}
    ${journalFold(state, day)}`;
}

/**
 * El diario del día, plegado al final de la línea de tiempo: lo escrito ese
 * día y el botón de la copia. Sale en todos los días en cuanto hay alguna nota
 * en el viaje, para poder guardar la copia desde cualquiera.
 */
function journalFold(state: AppState, day: Day): string {
  const notes = state.notes;
  // Sin notas no sale, salvo que haya una copia que ya no coincide (se borró la última).
  if (!notes || (!notes.items.length && !(notes.backedUp && notes.unsaved))) return '';
  const mine = notesOfDay(notes.items, day.id);
  const list = mine.length
    ? `<ul class="jnotes">${mine
        .map((n) => {
          const when = n.date === day.date ? n.time : `${niceDate(n.date)}, ${n.time}`;
          return `<li><button data-act="note-edit" data-id="${esc(n.id)}"><span class="at">${esc(when)}${
            n.stop ? ` · ${esc(n.stop)}` : ''
          }</span><span class="txt">${esc(n.text)}</span></button></li>`;
        })
        .join('')}</ul>`
    : '<p class="meta">No notes for this day yet.</p>';
  const [bDate, bTime] = (notes.backedUp ?? '').split(' ');
  const last = notes.backedUp ? `Last saved to Files ${esc(niceDate(bDate))}, ${esc(bTime ?? '')}` : 'Not saved to Files yet';
  const pending = notes.backedUp && notes.unsaved ? ` · ${notes.unsaved} change${notes.unsaved === 1 ? '' : 's'} since` : '';
  const backup = `<div class="backup"><p class="meta">${last}${pending}. Keeps the whole trip’s journal safe in iCloud Drive.</p>
    <button class="btn ghost" data-act="notes-backup">${ICONS.ext} Save journal to Files</button></div>`;
  return `<div class="sects day journal">${fold('Journal', list + backup, {
    count: mine.length,
    sum: notes.unsaved ? `${notes.unsaved} change${notes.unsaved === 1 ? '' : 's'} not saved to Files` : 'Saved to Files',
  })}</div>`;
}

/** La audioguía del día, plegada: en la línea de tiempo sólo ocupa una línea hasta que se abre. */
function dayAudio(state: AppState, plan: TripPayload, day: Day): string {
  const fold = audioFold(state, audioOfDay(plan, day.id));
  return fold ? `<div class="sects day">${fold}</div>` : '';
}

/**
 * Un párrafo largo, cortado a tres líneas con «Read more»: así todas las
 * páginas empiezan igual de altas. Si el texto cabe, la app esconde el botón.
 */
function clamped(text: string, cls: string): string {
  return `<details class="clamp"><summary><p class="${cls}">${esc(text)}</p><span class="more"></span></summary></details>`;
}

const nowLine = (now: number) => `<li class="nowline">Now · ${esc(formatClock(now))}</li>`;

/** La estancia a la que pertenece un sitio de categoría `lodging`, para abrir su página. */
function stayOfPlace(plan: TripPayload, day: Day, placeId: string): Stay | undefined {
  return plan.stays.find((st) => st.place === placeId) ?? stayOf(plan, day);
}

function stopRow(plan: TripPayload, tripId: string, day: Day, stop: Stop, now: number | null): string {
  const w = stop.waypoint;
  const place = plan.places[w.place];
  const lang = plan.primaryLanguage;
  const isMeal = (w.choices?.length ?? 0) > 0;
  const isSight = !!place && !NOT_SIGHTS.has(place.category ?? '') && !isMeal;

  const past = now !== null && stop.leave <= now;
  const current = now !== null && stop.arrive <= now && now < stop.leave;
  const classes = [
    w.priority === 'key' ? 'key' : '',
    w.priority === 'optional' ? 'optional' : '',
    isMeal ? 'meal' : '',
    past ? 'past' : '',
    current ? 'current' : '',
  ]
    .filter(Boolean)
    .join(' ');

  // El hotel abre su propia página; lo demás, la de la parada.
  const stay = place?.category === 'lodging' ? stayOfPlace(plan, day, w.place) : undefined;
  const href = stay
    ? routeHash({ name: 'hotel', tripId, stayId: stay.id })
    : routeHash({ name: 'stop', tripId, dayId: day.id, waypointId: w.id });

  const photo = isSight ? firstPhoto(place) : undefined;
  const icon = photo ? `<img src="${esc(small(photo))}" alt="" loading="lazy">` : categoryIcon(place?.category);

  const dead = w.anchor ? withTime(pick(w.anchor.label, lang) ?? w.anchor.type, w.anchor.time) : '';
  const closed = closedOnArrival(place, day, stop) ? 'Closed when you arrive' : '';
  const note = firstNote(w.notes);
  const choices = (w.choices ?? [])
    .map((id) => plan.places[id])
    .filter((pl): pl is Place => !!pl)
    .map((pl) => {
      const ph = firstPhoto(pl);
      return `<a class="chip ${ph ? '' : 'plain'}" href="${esc(
        routeHash({ name: 'place', tripId, dayId: day.id, placeId: pl.id }),
      )}">${ph ? `<img src="${esc(small(ph))}" alt="" loading="lazy">` : ''}${esc(pl.name)}</a>`;
    })
    .join('');

  return `<li class="${classes}">
    <div class="t">${esc(formatClock(stop.arrive))}${
      w.duration >= 15 ? `<small>until ${esc(formatClock(stop.leave))}</small>` : ''
    }</div>
    <div class="ic">${icon}</div>
    <div class="body"><a class="name" href="${esc(href)}"><span>${esc(place?.name ?? w.place)}</span>${
      (plan.audio ?? []).some((t) => t.place === w.place && t.day === day.id) ? `<span class="has-audio">${ICONS.sound}</span>` : ''
    }</a>
      ${w.getThere ? `<p class="how">${esc((pick(w.getThere.summary, lang) ?? '').split(' · ')[0])}</p>` : ''}
      ${dead ? `<p class="dead">${esc(dead)}</p>` : ''}
      ${closed ? `<p class="note warn">${closed}</p>` : ''}
      ${note ? `<p class="note ${note.type === 'warn' ? 'warn' : ''}">${esc(pick(note.text, lang) ?? '')}</p>` : ''}
      ${choices ? `<div class="chips">${choices}</div>` : ''}
    </div></li>`;
}

const closedOnArrival = (place: Place | undefined, day: Day, stop: Stop): boolean =>
  !!place && isOpenAt(place.hours, day.date, stop.arrive).state === 'closed';

/** Muchas etiquetas ya dicen la hora; repetirla detrás sólo mete ruido. */
const withTime = (text: string, time: string) => (text.includes(time) ? text : `${text} · ${time}`);

/**
 * El plazo que manda. Sólo cuentan los que se pueden perder: la hora de
 * entrada a un hotel no es uno de ellos.
 *
 * Un día `transit` es un reloj (§4.5), así que el plazo va en grande y con
 * cuenta atrás. En los demás días es una franja discreta.
 */
function deadlinePanel(plan: TripPayload, day: Day, schedule: Schedule, now: number | null): string {
  const lang = plan.primaryLanguage;
  const deadlines = schedule.stops.filter(
    (s) => s.waypoint.anchor && s.waypoint.anchor.type !== 'opening',
  );
  if (!deadlines.length) return '';

  const text = (s: Stop) =>
    pick(s.waypoint.anchor!.label, lang) ?? plan.places[s.waypoint.place]?.name ?? s.waypoint.place;
  const next = now === null ? deadlines[0] : deadlines.find((s) => parseAnchor(s) > now);

  if (day.type !== 'transit') {
    if (!next) return '';
    const at = parseAnchor(next);
    const left = now === null ? '' : ` · ${formatDuration(at - now)} left`;
    return `<div class="alert amber"><p>${esc(withTime(text(next), next.waypoint.anchor!.time))}${esc(left)}</p></div>`;
  }

  const big = (t: string) =>
    `<h1 style="font-size:3rem;font-variant-numeric:tabular-nums;margin:.2rem 0">${esc(t)}</h1>`;

  if (!next) {
    return `<div class="panel">
      <p class="meta">${esc(text(deadlines[deadlines.length - 1]))}</p>
      <p class="verdict ok">No deadlines left today.</p>
    </div>`;
  }

  // En grande va siempre la hora del plazo: la de salida del vuelo, no la del
  // cierre de facturación. Debajo, a qué hora hay que estar allí y, el día en
  // cuestión, cuánto falta.
  const at = parseAnchor(next);
  const place = plan.places[next.waypoint.place]?.name ?? next.waypoint.place;
  const beThere =
    next.waypoint.anchor!.type === 'departure' && next.arrive < at
      ? `Be at ${place} by ${formatClock(next.arrive)}`
      : '';

  if (now === null) {
    return `<div class="panel">
      <p class="meta">${esc(text(next))}</p>
      ${big(next.waypoint.anchor!.time)}
      <p class="verdict ok">${esc(beThere || `The plan starts at ${day.startTime}`)}</p>
    </div>`;
  }

  const left = at - now;
  const urgent = left <= 30;
  return `<div class="panel">
    <p class="meta">${esc(text(next))}</p>
    ${big(next.waypoint.anchor!.time)}
    <p class="verdict ${urgent ? 'bad' : 'ok'}">${esc(
      [`${formatDuration(left)} to go`, beThere].filter(Boolean).join(' · '),
    )}</p>
  </div>`;
}

const parseAnchor = (s: { waypoint: { anchor?: { time: string } | null } }): number => {
  const t = s.waypoint.anchor?.time ?? '00:00';
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
};

/* ── Sitios ──────────────────────────────────────────────────────────── */

const NEARBY_FILTERS: ReadonlyArray<readonly [NearbyFilter, string]> = [
  ['all', 'All'],
  ['see', 'See & do'],
  ['eat', 'Eat'],
];

/** Una fila de sitio: foto cuadrada, categoría, nombre y una línea. */
function spot(plan: TripPayload, tripId: string, day: Day, pl: Place, line: string): string {
  const ph = firstPhoto(pl);
  return `<li><a class="spot" href="${esc(routeHash({ name: 'place', tripId, dayId: day.id, placeId: pl.id }))}">
    <span class="pic">${ph ? `<img src="${esc(small(ph))}" alt="" loading="lazy">` : categoryIcon(pl.category)}</span>
    <span><p class="eyebrow">${esc(label(pl.category))}</p><span class="name">${esc(pl.name)}</span>${
      line ? `<p class="line">${esc(line)}</p>` : ''
    }</span></a></li>`;
}

/**
 * Lo que se visita hoy, en el orden del día pero sin horas (para eso está la
 * línea de tiempo); las comidas con sus opciones; y todo lo demás apuntado en
 * la zona, por cercanía. Es el plan B: si algo está cerrado, llueve o no
 * apetece, aquí hay de dónde tirar.
 */
function placesBody(state: AppState, plan: TripPayload, tripId: string, day: Day): string {
  const lang = plan.primaryLanguage;
  const schedule = computeSchedule(day);
  const seen = new Set<string>();
  const sights: string[] = [];
  const meals: string[] = [];

  for (const s of schedule.stops) {
    const w = s.waypoint;
    const pl = plan.places[w.place];
    if (!pl) continue;
    if (w.choices?.length) {
      const options = w.choices
        .map((id) => plan.places[id])
        .filter((p): p is Place => !!p && !seen.has(p.id))
        .map((p) => {
          seen.add(p.id);
          return spot(plan, tripId, day, p, pick(p.deep, lang) ?? '');
        })
        .join('');
      meals.push(`<li><p class="eyebrow a">${esc(pl.name)} · pick by mood</p><ul class="spots">${options}</ul></li>`);
      continue;
    }
    if (NOT_SIGHTS.has(pl.category ?? '') || seen.has(pl.id)) continue;
    seen.add(pl.id);
    const ph = firstPhoto(pl);
    sights.push(`<li><a class="card" href="${esc(routeHash({ name: 'stop', tripId, dayId: day.id, waypointId: w.id }))}">
      <span class="pic">${ph ? `<img src="${esc(small(ph))}" alt="" loading="lazy">` : categoryIcon(pl.category)}</span>
      <p class="eyebrow">${esc(label(pl.category))}</p><h3>${esc(pl.name)}</h3>
      <p class="line">${esc(pick(pl.deep, lang) ?? '')}</p></a></li>`);
  }

  // Lo demás de la zona, medido desde el hotel o, si se ha pedido, desde donde se está.
  const stay = stayOf(plan, day);
  const area = stay?.area;
  const hotel = stay?.place ? plan.places[stay.place]?.coords : null;
  const fromMe = state.nearbySort === 'me' && !!state.position;
  const origin = fromMe ? state.position : hotel;
  const metres = (pl: Place) => (origin && pl.coords ? haversine(origin, pl.coords) : null);
  const kind = (pl: Place) => (pl.category === 'food' ? 'eat' : 'see');

  const near = Object.values(plan.places)
    .filter((pl) => area && pl.area === area && !NOT_SIGHTS.has(pl.category ?? '') && !seen.has(pl.id))
    .filter((pl) => state.nearby === 'all' || kind(pl) === state.nearby)
    .sort((a, b) => {
      const da = metres(a);
      const db = metres(b);
      if (da !== null && db !== null) return da - db;
      if (da !== null || db !== null) return da !== null ? -1 : 1;
      return a.name.localeCompare(b.name);
    })
    .map((pl) => {
      const away = metres(pl);
      const where = away !== null ? `${formatDistance(away)} ${fromMe ? 'from you' : 'from the hotel'}` : '';
      return spot(plan, tripId, day, pl, [where, pick(pl.deep, lang) ?? ''].filter(Boolean).join(' · '));
    })
    .join('');

  const chips = NEARBY_FILTERS.map(
    ([key, text]) =>
      `<button class="chip" data-act="nearby" data-filter="${key}" aria-pressed="${state.nearby === key}">${text}</button>`,
  ).join('');
  const fromWhere = hotel
    ? `<button class="chip" data-act="nearby-sort" data-sort="${fromMe ? 'hotel' : 'me'}">${
        fromMe ? 'From the hotel' : 'From where I am'
      }</button>`
    : '';

  return `${sights.length ? `<div class="section"><h2>Today</h2><span class="meta">${sights.length} place${sights.length === 1 ? '' : 's'}</span></div><ul class="cards">${sights.join('')}</ul>` : ''}
    <div class="sects">
    ${meals.length ? fold('Food & snacks', `<ul class="meals">${meals.join('')}</ul>`, { sum: 'Pick by mood' }) : ''}
    ${fold(
      'Also around here',
      `<div class="filters">${chips}<span class="grow"></span>${fromWhere}</div>
      ${near ? `<ul class="spots">${near}</ul>` : '<p class="empty">Nothing else listed for this area yet.</p>'}`,
      { sum: area ?? undefined },
    )}
    </div>`;
}

/* ── Reservas ────────────────────────────────────────────────────────── */

/** Lo que una tarjeta de reserva necesita, venga de `stays` o de `bookings`. */
interface BookingCard {
  date: string;
  kind: string;
  icon: string;
  when: string;
  title: string;
  href?: string;
  status?: Booking['status'];
  ref?: string | null;
  provider?: string | null;
  place?: Place;
  lines: string[];
}

function cardOfStay(plan: TripPayload, tripId: string, stay: Stay): BookingCard {
  const lang = plan.primaryLanguage;
  const place = stay.place ? plan.places[stay.place] : undefined;
  return {
    date: stay.from,
    kind: 'Hotel',
    icon: ICONS.bed,
    when: `${niceDate(stay.from)} → ${niceDate(stay.to)}`,
    title: stay.name,
    href: routeHash({ name: 'hotel', tripId, stayId: stay.id }),
    ref: stay.confirmation,
    place,
    lines: [pick(stay.notes, lang)].filter((l): l is string => !!l),
  };
}

function cardOfBooking(plan: TripPayload, b: Booking): BookingCard {
  const lang = plan.primaryLanguage;
  return {
    date: b.date,
    kind: { flight: 'Flight', activity: 'Activity', transfer: 'Transfer' }[b.kind],
    icon: b.kind === 'flight' ? ICONS.plane : b.kind === 'transfer' ? ICONS.car : ICONS.walk,
    when: niceDate(b.date),
    title: pick(b.title, lang) ?? b.id,
    status: b.status,
    ref: b.ref,
    provider: b.provider,
    place: b.place ? plan.places[b.place] : undefined,
    lines: (b.lines ?? []).map((l) => pick(l, lang)).filter((l): l is string => !!l),
  };
}

function bookingCard(c: BookingCard): string {
  const phone = c.place?.contact?.phone;
  const status =
    c.status === 'todo'
      ? '<p class="verdict bad">Not booked yet</p>'
      : c.status === 'pending'
        ? '<p class="verdict">Requested, not confirmed yet</p>'
        : '';
  const body = `<div class="ic">${c.icon}</div><div>
    <p class="eyebrow">${esc(c.kind)} · ${esc(c.when)}</p>
    <h3>${esc(c.title)}</h3>
    ${c.ref ? `<p class="ref">${esc(c.ref)}</p>` : ''}
    ${status}
    <dl>
      ${c.provider ? `<dt>With</dt><dd>${esc(c.provider)}</dd>` : ''}
      ${c.place?.address ? `<dt>Address</dt><dd>${esc(c.place.address)}</dd>` : ''}
      ${phone ? `<dt>Phone</dt><dd>${esc(phone)}</dd>` : ''}
    </dl>
    ${c.lines.length ? `<ul>${c.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
  </div>`;
  return c.href
    ? `<a class="panel bk" href="${esc(c.href)}">${body}</a>`
    : `<div class="panel bk">${body}</div>`;
}

/** Las reservas que hacen falta ese día: el vuelo, lo reservado y dónde se duerme. */
function bookingsBody(plan: TripPayload, tripId: string, day: Day): string {
  const cards = [
    ...(plan.bookings ?? []).filter((b) => b.date === day.date).map((b) => cardOfBooking(plan, b)),
    // El día de salida de un hotel también cuenta: hay que dejar la habitación.
    ...plan.stays
      .filter((st) => st.from <= day.date && day.date <= st.to)
      .map((st) => cardOfStay(plan, tripId, st)),
  ];
  // Los pases van primero: se enseñan en el control, antes que nada más del día.
  const passes = (plan.passes ?? []).filter((p) => p.date === day.date).map((p) => passCard(plan, tripId, p));
  const all = `<p class="allbook"><a class="chip" href="${esc(routeHash({ name: 'bookings', tripId }))}">${ICONS.ticket} All bookings</a></p>`;
  return (
    (cards.length || passes.length
      ? passes.join('') + cards.map(bookingCard).join('')
      : '<p class="empty">No bookings for this day.</p>') + all
  );
}

/** Todas las reservas del viaje, por fecha. */
export function bookingsScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'bookings') return NOT_FOUND;

  // Con fecha y HTML, para ordenar juntas las reservas, los hoteles y los pases.
  // `until` es el último día en que sirve: el hotel, hasta el día de salida.
  const cards = [
    ...(plan.bookings ?? []).map((b) => ({ date: b.date, until: b.date, html: bookingCard(cardOfBooking(plan, b)) })),
    ...plan.stays.map((st) => ({ date: st.from, until: st.to, html: bookingCard(cardOfStay(plan, route.tripId, st)) })),
    ...(plan.passes ?? []).map((p) => ({ date: p.date, until: p.date, html: passCard(plan, route.tripId, p) })),
  ].sort((x, y) => x.date.localeCompare(y.date));

  // Lo que ya pasó se esconde para que lo que viene esté arriba; un botón lo trae de vuelta.
  const todayIso = today(state.clock);
  const past = cards.filter((c) => c.until < todayIso).length;
  const shown = state.showPast ? cards : cards.filter((c) => c.until >= todayIso);
  const toggle = past
    ? `<div class="cl-top"><p class="meta">${past} past · ${cards.length - past} to come</p>
      <button class="chip" data-act="toggle-past" aria-pressed="${state.showPast}">${
        state.showPast ? 'Hide past' : `Show past · ${past}`
      }</button></div>`
    : '';

  // Se llega desde el viaje o desde las reservas de un día: «Back» vale para los dos.
  return `<div class="bar">${backLink(routeHash({ name: 'trip', tripId: route.tripId }), 'Back')}</div>
    <h1>Bookings</h1>
    ${toggle}
    ${
      shown.length
        ? shown.map((c) => (c.until < todayIso ? `<div class="bk-past">${c.html}</div>` : c.html)).join('')
        : `<p class="empty">${cards.length ? 'All bookings are in the past.' : 'No bookings yet.'}</p>`
    }
    ${passportSection(plan, route.tripId)}
    ${insuranceSection(plan)}`;
}

/**
 * Las copias de los pasaportes, al final de «All bookings» junto al seguro:
 * sirven cualquier día, no uno concreto. Un botón por viajero.
 */
function passportSection(plan: TripPayload, tripId: string): string {
  const list = plan.passports ?? [];
  if (!list.length) return '';
  const buttons = list
    .map(
      (pp, i) =>
        `<a class="btn ghost" href="${esc(routeHash({ name: 'passport', tripId, holder: i }))}">${ICONS.passport} ${esc(pp.name)}</a>`,
    )
    .join('');
  return `<div class="section"><h2>Passports</h2></div>
    <div class="panel bk passports"><div class="ic">${ICONS.passport}</div><div>
      <p class="eyebrow">Copies</p>
      <h3>Passport data pages</h3>
      <div class="btns">${buttons}</div>
      <ul><li>A copy is not valid for travel: carry the original at immigration, hotel check-in and rentals.</li></ul>
    </div></div>`;
}

/**
 * La copia del pasaporte de un viajero, a todo el ancho para leerla de cerca
 * (se puede ampliar con dos dedos). Debajo, el número en grande para copiarlo
 * en el formulario de un hotel, y los demás viajeros a un toque.
 */
export function passportScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'passport') return NOT_FOUND;
  const list = plan.passports ?? [];
  const pp: PassportCopy | undefined = list[route.holder];
  if (!pp) return `<p class="empty">Passport not found.</p>`;

  const others = list
    .map((p, i) =>
      i === route.holder
        ? `<span class="btn">${esc(p.name)}</span>`
        : `<a class="btn ghost" href="${esc(routeHash({ ...route, holder: i }))}">${esc(p.name)}</a>`,
    )
    .join('');
  const facts = [
    pp.country ? `<dt>Issued by</dt><dd>${esc(pp.country)}</dd>` : '',
    pp.expires ? `<dt>Expires</dt><dd>${esc(longDate(pp.expires, plan.primaryLanguage))}</dd>` : '',
  ].join('');

  return `<div class="bar">${backLink(routeHash({ name: 'bookings', tripId: route.tripId }), 'Bookings')}</div>
    <div class="pass passport">
      <p class="eyebrow">Passport copy</p>
      <h1>${esc(pp.name)}</h1>
      <div class="scan"><img src="${esc(pp.image)}" alt="Passport data page of ${esc(pp.name)}"></div>
      ${pp.number ? `<p class="ref">${esc(pp.number)}</p>` : ''}
      ${facts ? `<dl>${facts}</dl>` : ''}
      ${list.length > 1 ? `<div class="btns">${others}</div>` : ''}
    </div>`;
}

/**
 * Un pase en la lista de reservas: un botón por viajero, que abre su QR a
 * pantalla completa. El QR no va aquí: a tamaño de tarjeta no lo lee nadie.
 */
function passCard(plan: TripPayload, tripId: string, pass: Pass): string {
  const lang = plan.primaryLanguage;
  const lines = (pass.lines ?? []).map((l) => pick(l, lang)).filter((l): l is string => !!l);
  const buttons = pass.holders
    .map(
      (h, i) =>
        `<a class="btn ghost" href="${esc(routeHash({ name: 'pass', tripId, passId: pass.id, holder: i }))}">${ICONS.qr} ${esc(h.name)}</a>`,
    )
    .join('');
  return `<div class="panel bk pass-card"><div class="ic">${ICONS.qr}</div><div>
    <p class="eyebrow">Pass · ${esc(niceDate(pass.date))}</p>
    <h3>${esc(pick(pass.title, lang) ?? pass.id)}</h3>
    <div class="btns">${buttons}</div>
    ${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
  </div></div>`;
}

/**
 * El QR de un viajero, tan grande como quepa y sobre blanco, para ponerlo
 * delante del lector. Debajo, el número en grande por si el lector falla, y
 * los demás viajeros a un toque: en el mostrador se enseñan uno detrás de otro.
 */
export function passScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'pass') return NOT_FOUND;
  const pass = (plan.passes ?? []).find((p) => p.id === route.passId);
  const holder = pass?.holders[route.holder];
  if (!pass || !holder) return `<p class="empty">Pass not found.</p>`;
  const lang = plan.primaryLanguage;
  const title = pick(pass.title, lang) ?? pass.id;

  // Volver lleva a las reservas de ese día, que es de donde se viene; si el
  // día no está en el viaje, a todas las reservas.
  const day = plan.days.find((d) => d.date === pass.date);
  const back = day
    ? backLink(routeHash({ name: 'day', tripId: route.tripId, dayId: day.id, tab: 'bookings' }), 'Bookings')
    : backLink(routeHash({ name: 'bookings', tripId: route.tripId }), 'Bookings');

  const others = pass.holders
    .map((h, i) =>
      i === route.holder
        ? `<span class="btn">${esc(h.name)}</span>`
        : `<a class="btn ghost" href="${esc(routeHash({ ...route, holder: i }))}">${esc(h.name)}</a>`,
    )
    .join('');

  return `<div class="bar">${back}</div>
    <div class="pass">
      <p class="eyebrow">${esc(title)}</p>
      <h1>${esc(holder.name)}</h1>
      <div class="qr"><img src="${esc(holder.code)}" alt="QR code for ${esc(holder.name)}"></div>
      ${holder.ref ? `<p class="ref">${esc(holder.ref)}</p>` : ''}
      ${pass.holders.length > 1 ? `<div class="btns">${others}</div>` : ''}
    </div>`;
}

/**
 * Los seguros, al final de «All bookings». Los teléfonos son botones: el de
 * urgencias se pulsa con prisa, no se copia.
 */
function insuranceSection(plan: TripPayload): string {
  const list = plan.insurance ?? [];
  if (!list.length) return '';
  const lang = plan.primaryLanguage;
  const cards = list.map((ins) => {
    const lines = (ins.lines ?? []).map((l) => pick(l, lang)).filter((l): l is string => !!l);
    const phones = (ins.phones ?? [])
      .map(
        (ph) =>
          `<a class="btn ghost" href="tel:${esc(ph.number.replace(/[^\d+]/g, ''))}">${ICONS.phone} ${esc(
            pick(ph.label, lang) ?? 'Call',
          )} · ${esc(ph.number)}</a>`,
      )
      .join('');
    return `<div class="panel bk ins"><div class="ic">${ICONS.shield}</div><div>
      <p class="eyebrow">Insurance</p>
      <h3>${esc(pick(ins.title, lang) ?? ins.id)}</h3>
      ${ins.ref ? `<p class="ref">${esc(ins.ref)}</p>` : ''}
      ${ins.provider ? `<dl><dt>With</dt><dd>${esc(ins.provider)}</dd></dl>` : ''}
      ${phones ? `<div class="btns">${phones}</div>` : ''}
      ${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    </div></div>`;
  });
  return `<div class="section"><h2>Insurance</h2></div>${cards.join('')}`;
}

/* ── Listas para marcar ──────────────────────────────────────────────── */

/** «For leaving <hotel>», en la lista que vale para un hotel. */
function scopeLine(plan: TripPayload, list: Checklist, todayIso: string): string {
  if (list.reset !== 'stay') return '';
  const stay = checkoutStay(plan, todayIso);
  return stay ? `For leaving ${stay.name}` : '';
}

/** Todas las listas del viaje, con cuántas cosas hay marcadas en cada una. */
export function listsScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'lists') return NOT_FOUND;
  const todayIso = today(state.clock);

  const rows = visibleLists(plan)
    .map((list) => {
      const { done, total } = progress(plan, list, state.checks, todayIso);
      const pct = total ? Math.round((done / total) * 100) : 0;
      const scope = scopeLine(plan, list, todayIso);
      return `<li><a class="panel listrow${total && done === total ? ' all' : ''}" href="${esc(
        routeHash({ name: 'list', tripId: route.tripId, listId: list.id }),
      )}"><span><h3>${esc(list.title)}</h3>
        <p class="meta">${done} of ${total} done${scope ? ` · ${esc(scope)}` : ''}</p>
        <span class="bar-done"><i style="width:${pct}%"></i></span></span>
        <span class="go">${ICONS.chev}</span></a></li>`;
    })
    .join('');

  return `<div class="bar">${backLink(
    routeHash({ name: 'trip', tripId: route.tripId }),
    pick(plan.title, plan.primaryLanguage) ?? 'Trip',
  )}</div>
    <h1>Lists</h1>
    ${rows ? `<ul class="lists">${rows}</ul>` : '<p class="empty">This trip has no lists.</p>'}`;
}

/**
 * Una lista. Tocar una línea la marca o la desmarca; al final de cada sección
 * se puede añadir algo, y lo añadido se puede quitar. Lo del archivo no se
 * quita desde aquí: se cambia en el archivo.
 */
export function listScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'list') return NOT_FOUND;
  const list = (plan.checklists ?? []).find((l) => l.id === route.listId);
  if (!list) return `<p class="empty">List not found.</p>`;
  const todayIso = today(state.clock);
  const scope = scopeOf(plan, list, todayIso);
  const { done, total } = progress(plan, list, state.checks, todayIso);
  const forWhat = scopeLine(plan, list, todayIso);

  const hideDone = !!state.checks?.hideDone;
  const isDone = (id: string) => !!state.checks?.ticks[tickKey(list.id, scope, id)];

  const sections = sectionsOf(list, state.checks)
    .map((section) => {
      const shown = hideDone ? section.items.filter((i) => !isDone(i.id)) : section.items;
      // Una sección hecha del todo, con lo hecho escondido, se queda en una línea.
      const allDone =
        hideDone && section.items.length && !shown.length ? `<p class="meta">All ${section.items.length} done</p>` : '';
      const items = shown
        .map((item) => {
          const key = tickKey(list.id, scope, item.id);
          const ticked = isDone(item.id);
          return `<li class="${ticked ? 'done' : ''}" data-item="${esc(item.id)}"><button class="check" data-act="tick" data-key="${esc(key)}" aria-pressed="${ticked}">
              <span class="box">${ticked ? ICONS.tick : ''}</span>
              <span class="txt">${esc(item.text)}${item.note ? `<small>${esc(item.note)}</small>` : ''}</span></button>${
                item.added
                  ? `<button class="drop" data-act="remove-item" data-list="${esc(list.id)}" data-item="${esc(
                      item.id,
                    )}" aria-label="Remove ${esc(item.text)}">${ICONS.close}</button>`
                  : ''
              }<span class="grip" data-grip aria-hidden="true">${ICONS.grip}</span></li>`;
        })
        .join('');
      return `<section class="cl">${section.title ? `<h2>${esc(section.title)}</h2>` : ''}${allDone}
        <ul class="checks" data-list="${esc(list.id)}" data-section="${section.index}">${items}</ul>
        <form class="add" data-form="add" data-list="${esc(list.id)}" data-section="${section.index}">
          <input name="text" placeholder="Add to ${esc(section.title ?? 'this list')}" autocomplete="off" enterkeyhint="done" aria-label="New item">
          <button class="btn ghost" type="submit">Add</button></form></section>`;
    })
    .join('');

  return `<div class="bar">${backLink(routeHash({ name: 'lists', tripId: route.tripId }), 'Lists')}</div>
    ${forWhat ? `<p class="eyebrow">${esc(forWhat)}</p>` : ''}
    <h1>${esc(list.title)}</h1>
    <div class="cl-top"><p class="meta">${done} of ${total} done</p>
      <button class="chip" data-act="hide-done" aria-pressed="${hideDone}">${hideDone ? `Show done${done ? ` · ${done}` : ''}` : 'Hide done'}</button></div>
    ${sections}
    ${done ? `<div class="btns"><button class="btn ghost" data-act="clear-ticks" data-list="${esc(list.id)}" data-scope="${esc(scope)}">Untick all</button></div>` : ''}`;
}

/* ── Dinero ──────────────────────────────────────────────────────────── */

/** «฿», «€»: el símbolo corto de una moneda, o su código si no tiene. */
export function symbolOf(currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? currency;
  } catch {
    return currency;
  }
}

/**
 * El conversor: dos campos, la moneda del viaje y el euro. Al escribir en uno
 * se rellena el otro sin repintar (app.ts), para no cerrar el teclado. Debajo,
 * la tabla de los billetes de siempre y de dónde sale el cambio.
 */
export function moneyScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'money') return NOT_FOUND;
  const local = plan.currency;
  const home = HOME_CURRENCY;
  const rate = state.rate;
  const todayIso = today(state.clock);

  // Lo escrito se conserva en el estado; el otro campo se calcula.
  const typed = parseAmount(state.money.amount);
  const other =
    rate && typed !== null
      ? state.money.side === 'local'
        ? plainAmount(toHome(typed, rate), home, rate)
        : plainAmount(toLocal(typed, rate), local, rate)
      : '';
  const value = (side: 'local' | 'home') => (state.money.side === side ? state.money.amount : other);
  const field = (side: 'local' | 'home', currency: string) =>
    `<label><span class="sym">${esc(symbolOf(currency))}</span><input data-money="${side}" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="0" value="${esc(
      value(side),
    )}" aria-label="Amount in ${esc(currency)}"${rate ? '' : ' disabled'}><span class="code">${esc(currency)}</span></label>`;

  const age = rate ? daysApart(rate.date, todayIso) : 0;
  const source = !rate
    ? ''
    : rate.source === 'manual'
      ? `Your rate, set ${esc(niceDate(rate.date))}`
      : `Official rate of ${esc(niceDate(rate.date))}${age > 7 ? ' · may be out of date' : ''}`;
  const rateLine = rate
    ? `<div class="rateline"><span><b>1 ${esc(home)} = ${esc(formatMoney(rate.perHome, local))}</b>
        <span class="meta">${source}</span></span>
        <button class="chip" data-act="rate-update"${state.rateLoading ? ' disabled' : ''}>${state.rateLoading ? 'Updating…' : rate.source === 'manual' ? 'Use official' : 'Update'}</button></div>`
    : `<div class="panel"><h3>No exchange rate yet</h3>
        <p>Connect to the internet and tap Update, or type below the rate the exchange booth gives you.</p>
        <div class="btns"><button class="btn" data-act="rate-update"${state.rateLoading ? ' disabled' : ''}>${state.rateLoading ? 'Updating…' : 'Update'}</button></div></div>`;

  const glance = rate
    ? `<h2>At a glance</h2><ul class="glance">${quickAmounts(rate)
        .map(
          (n) =>
            `<li><span>${esc(formatMoney(n, local, rate))}</span><span>${esc(formatMoney(toHome(n, rate), home))}</span></li>`,
        )
        .join('')}</ul>`
    : '';

  const items = state.expenses?.items ?? [];
  const both = (t: { local: number; home: number }) => `${formatMoney(t.local, local, rate ?? undefined)} · ${formatMoney(t.home, home)}`;
  const spent = items.length
    ? `<div class="section"><h2>Spent</h2><span class="meta">${esc(both(totals(items)))}</span></div>
      ${expenseDays(items)
        .map(
          (d) => `<h3 class="spend-day"><span>${esc(niceDate(d.date))}</span><span>${esc(both(d))}</span></h3>
        <ul class="glance spent">${d.items
          .map(
            (x) => `<li><span class="w"><b>${esc(x.what || 'No description')}</b><small>${esc(x.time)}</small></span>
              <span class="a"><b>${esc(formatMoney(x.local, local, rate ?? undefined))}</b><small>${esc(formatMoney(x.home, home))}</small></span>
              <button class="drop" data-act="spend-remove" data-id="${esc(x.id)}" aria-label="Remove ${esc(x.what || 'expense')}">${ICONS.close}</button></li>`,
          )
          .join('')}</ul>`,
        )
        .join('')}`
    : '';

  // El diálogo para el concepto: la cantidad la pone app.ts al abrirlo.
  const dialog = `<dialog class="spend" id="spend"><form data-form="expense">
      <p class="eyebrow">Add expense</p>
      <p class="amt" data-spend-amount></p>
      <input name="what" placeholder="What was it?" autocomplete="off" enterkeyhint="done" aria-label="What was it?">
      <div class="btns"><button type="button" class="btn ghost" data-act="spend-cancel">Cancel</button><button class="btn" type="submit">Save</button></div>
    </form></dialog>`;

  return `<div class="bar">${backLink(routeHash({ name: 'trip', tripId: route.tripId }), 'Back')}</div>
    <h1>Money</h1>
    <div class="conv">${field('local', local)}${field('home', home)}</div>
    <button class="btn addspend" data-act="spend-open"${rate && typed !== null && typed > 0 ? '' : ' disabled'}>Add as expense</button>
    ${rateLine}
    ${spent}
    ${glance}
    <details class="fold"><summary>Use a different rate</summary>
      <p class="meta">Exchange booths and card payments give a little less than the official rate. Type the ${esc(
        local,
      )} you get for 1 ${esc(home)} to convert with that instead.</p>
      <form class="add" data-form="rate"><input name="rate" inputmode="decimal" autocomplete="off" enterkeyhint="done" placeholder="${esc(
        local,
      )} for 1 ${esc(home)}" aria-label="${esc(local)} for 1 ${esc(home)}"><button class="btn ghost" type="submit">Set</button></form></details>
    ${dialog}`;
}

/* ── Hotel ───────────────────────────────────────────────────────────── */

/* ── Cómo llegar, consejos y audioguía ───────────────────────────────── */

/**
 * Un trayecto: la línea de resumen (medio, tiempo, coste), los pasos
 * numerados y, plegadas, las otras formas de hacerlo. La misma ficha sale en
 * la parada de llegada y en la de salida; sólo cambia el título.
 */
function directionsPanel(title: string, d: Directions | null | undefined, lang: string, folded?: 'open' | 'closed'): string {
  if (!d) return '';
  const summary = pick(d.summary, lang);
  const steps = (d.steps ?? []).map((st) => pick(st, lang)).filter((t): t is string => !!t);
  const alts = (d.alternatives ?? []).map((a) => pick(a, lang)).filter((t): t is string => !!t);
  if (!summary && !steps.length) return '';
  const body = `${steps.length ? `<ol>${steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    ${alts.length ? `<details class="alts"><summary>Other ways · ${alts.length}</summary><ul>${alts.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>` : ''}`;
  // Plegado (la página del hotel, que junta varios trayectos): el título y el resumen hacen de pestaña.
  if (folded) {
    return `<details class="panel route folded"${folded === 'open' ? ' open' : ''}><summary><span class="eyebrow a">${esc(title)}</span>${
      summary ? `<span class="sum">${esc(summary)}</span>` : ''
    }</summary>${body}</details>`;
  }
  return `<div class="panel route"><p class="eyebrow a">${esc(title)}</p>
    ${summary ? `<p class="sum">${esc(summary)}</p>` : ''}
    ${body}
  </div>`;
}

/**
 * Una sección plegada del final de una página. Todas iguales y en el mismo
 * orden (Getting around, The story, Tips and tricks, Good to know, Nearby):
 * cerradas ocupan una línea, con lo que cuentan o una línea de resumen.
 */
function fold(title: string, body: string, o: { count?: number; sum?: string } = {}): string {
  if (!body) return '';
  return `<details class="sect"><summary><span class="st">${esc(title)}${
    o.count ? ` <span class="n">${o.count}</span>` : ''
  }</span>${o.sum ? `<span class="sum">${esc(o.sum)}</span>` : ''}</summary><div class="sect-body">${body}</div></details>`;
}

/** Los consejos del sitio. */
function tipsFold(tips: Localized[] | undefined, lang: string): string {
  const items = (tips ?? []).map((t) => pick(t, lang)).filter((t): t is string => !!t);
  if (!items.length) return '';
  return fold('Tips and tricks', `<ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`, { count: items.length });
}

/** «Good to know»: notas del día, datos del sitio, dirección, teléfono y enlaces. */
const goodToKnow = (items: string[]): string =>
  items.length ? fold('Good to know', `<ul>${items.join('')}</ul>`, { count: items.length }) : '';

/**
 * Los capítulos de la audioguía como botones de reproducir. Un capítulo cuyo
 * archivo no está en el teléfono se ve apagado, y al pie se dice dónde se
 * cargan: el audio va aparte del archivo de viaje.
 */
function audioFold(state: AppState, tracks: AudioTrack[]): string {
  if (!tracks.length) return '';
  const rows = tracks
    .map((t) => {
      const have = state.audioFiles.has(t.file);
      const on = state.audioNow === t.file;
      return `<li><button class="track${on ? ' on' : ''}" data-act="play" data-file="${esc(t.file)}"${have ? '' : ' disabled'}>
        <span class="pl">${on ? ICONS.sound : ICONS.play}</span><span class="tt">${esc(t.title)}</span>
        <span class="mn">${have ? (t.minutes ? `${t.minutes} min` : '') : 'not loaded'}</span></button></li>`;
    })
    .join('');
  const missing = tracks.some((t) => !state.audioFiles.has(t.file));
  const minutes = tracks.reduce((sum, t) => sum + (t.minutes ?? 0), 0);
  // Plegada, dice si suena algo de aquí; si no, lo que dura entera.
  const playing = tracks.some((t) => state.audioNow === t.file);
  return fold(
    'Audio guide',
    `<div class="audio"><ul>${rows}</ul>${
      missing ? `<p class="meta">Some audio is not on this phone yet: load it in <a href="#/settings">Settings › Audio guide</a>.</p>` : ''
    }</div>`,
    { count: tracks.length, sum: playing ? 'Playing now' : minutes ? `${minutes} min` : undefined },
  );
}

/**
 * Los trayectos de una estancia: cada llegada al hotel y cada salida de él que
 * tenga indicaciones, en orden. La página del hotel no es de un día concreto,
 * así que los junta todos, plegados; se abre el de hoy o, si no, el primero.
 */
function stayRoutes(plan: TripPayload, stay: Stay, lang: string): string {
  if (!stay.place) return '';
  const found: { date: string; title: string; d: Directions }[] = [];
  for (const day of plan.days) {
    if (day.date < stay.from || day.date > stay.to) continue;
    day.waypoints.forEach((w, i) => {
      if (!w.getThere || i === 0) return;
      const prev = day.waypoints[i - 1];
      if (w.place === prev.place) return;
      const when = shortDay(day.date);
      if (w.place === stay.place) {
        found.push({ date: day.date, title: `${when} · getting here from ${plan.places[prev.place]?.name ?? prev.place}`, d: w.getThere });
      } else if (prev.place === stay.place) {
        found.push({ date: day.date, title: `${when} · from here to ${plan.places[w.place]?.name ?? w.place}`, d: w.getThere });
      }
    });
  }
  if (!found.length) return '';
  // Dentro, cada trayecto plegado: el título y la línea de resumen ya dicen lo esencial.
  return fold('Getting around', found.map((f) => directionsPanel(f.title, f.d, lang, 'closed')).join(''), {
    count: found.length,
    sum: 'Every way in and out of this hotel',
  });
}

const shortDay = (iso: string): string =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

const audioOfPlace = (plan: TripPayload, placeId: string): AudioTrack[] =>
  (plan.audio ?? []).filter((t) => t.place === placeId);

const audioOfDay = (plan: TripPayload, dayId: string): AudioTrack[] =>
  (plan.audio ?? []).filter((t) => t.day === dayId);

/**
 * La página del hotel: la foto, la dirección en el idioma local en grande
 * (es lo que se enseña al taxista), el mapa y el teléfono, y los datos de la
 * estancia.
 */
export function hotelScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'hotel') return NOT_FOUND;
  const stay = plan.stays.find((st) => st.id === route.stayId);
  if (!stay) return `<p class="empty">Stay not found.</p>`;
  const lang = plan.primaryLanguage;
  const place = stay.place ? plan.places[stay.place] : undefined;
  const todayIso = today(state.clock);
  const nights = daysBetween(stay.from, stay.to);
  const tonight = stay.from <= todayIso && todayIso < stay.to ? daysBetween(stay.from, todayIso) + 1 : 0;

  const photo = firstPhoto(place);
  const hero = photo ? heroFigure(photo, lang) : '';
  const local = [place?.nameLocal, place?.addressLocal].filter((s): s is string => !!s);
  const taxi = local.length
    ? `<div class="taxi"><p class="eyebrow">Show this to the taxi driver</p>${local
        .map((l) => `<p class="thai">${esc(l)}</p>`)
        .join('')}</div>`
    : '';
  const buttons = place ? actionButtons(place) : '';
  const notes = [pick(stay.notes, lang), pick(place?.deep, lang)].filter((s): s is string => !!s);
  const facts = [
    ...(place?.facts ?? []).map((f) => `<li>${esc(pick(f.text, lang) ?? '')}</li>`),
    ...(place ? contactItems(place, lang) : []),
  ];

  return `<div class="screen place" ${areaStyle(areaColor(plan, stay.area))}>
    <div class="bar">${backLink(routeHash({ name: 'trip', tripId: route.tripId }), 'Back')}<span class="eyebrow a">Hotel${
      stay.area ? ` · ${esc(stay.area)}` : ''
    }</span></div>
    ${hero}
    <h1>${esc(stay.name)}</h1>
    <p class="meta">${nights} night${nights === 1 ? '' : 's'} · ${esc(niceDate(stay.from))} → ${esc(niceDate(stay.to))}${
      tonight ? ` · tonight is night ${tonight} of ${nights}` : ''
    }</p>
    ${notes.length ? clamped(notes.join(' '), 'lead') : ''}
    ${taxi}
    ${buttons ? `<div class="btns">${buttons}</div>` : ''}
    ${stay.confirmation ? `<dl class="facts"><dt>Confirmation</dt><dd>${esc(stay.confirmation)}</dd></dl>` : ''}
    <div class="sects">
      ${place ? audioFold(state, audioOfPlace(plan, place.id)) : ''}
      ${stayRoutes(plan, stay, lang)}
      ${tipsFold(place?.tips, lang)}
      ${goodToKnow(facts)}
      ${place ? nearbySection(plan, route.tripId, daysOfStay(plan, stay)[0] ?? plan.days[0], place) : ''}
    </div>
  </div>`;
}

/* ── Parada y sitio ──────────────────────────────────────────────────── */

/** Una parada del plan: el sitio, más su hora, su plazo y sus notas de ese día. */
export function stopScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'stop') return NOT_FOUND;
  const day = plan.days.find((d) => d.id === route.dayId);
  const stop = day && computeSchedule(day).stops.find((s) => s.waypoint.id === route.waypointId);
  if (!day || !stop) return NOT_FOUND;

  const lang = plan.primaryLanguage;
  const w = stop.waypoint;
  const place = plan.places[w.place];
  const stay = stayOf(plan, day);
  const back = `<div class="bar day">${backLink(
    routeHash({ name: 'day', tripId: route.tripId, dayId: day.id, tab: 'timeline' }),
    pick(day.title, lang) ?? day.id,
  )}${whereLabel(plan, day, stay?.area)}${pager(plan, route)}</div>`;
  if (!place) return `${back}<p class="empty">Unknown place: ${esc(w.place)}</p>`;

  const when =
    stop.leave > stop.arrive
      ? `${formatClock(stop.arrive)}–${formatClock(stop.leave)}`
      : formatClock(stop.arrive);
  const travel = w.travelFrom > 0 ? ` · ${w.travelFrom} min ${w.travelMode ?? 'walking'} to get here` : '';

  const anchor = w.anchor
    ? `<p class="anchor ${w.anchor.hard ? 'hard' : 'soft'}">${esc(
        withTime(pick(w.anchor.label, lang) ?? w.anchor.type, w.anchor.time),
      )}</p>`
    : '';

  const open = isOpenAt(place.hours, day.date, stop.arrive);
  let conflict = '';
  if (open.state === 'closed') {
    const windows = open.windows.map((r) => `${r[0]}–${r[1]}`).join(', ') || 'closed all day';
    conflict = `<p class="conflict">${
      whyClosed(open.windows, stop.arrive) === 'too-early'
        ? `You arrive at ${esc(formatClock(stop.arrive))} and it does not open until ${esc(windows)}`
        : `You arrive at ${esc(formatClock(stop.arrive))} and it closes ${esc(windows)}`
    }</p>`;
  }

  const choices = (w.choices ?? [])
    .map((id) => plan.places[id])
    .filter((pl): pl is Place => !!pl)
    .map((pl) => spot(plan, route.tripId, day, pl, pick(pl.deep, lang) ?? ''))
    .join('');

  // El trayecto se enseña en sus dos extremos: aquí cómo se llega, y cómo se
  // sigue a la parada siguiente, por si en la de salida no se miró.
  const index = day.waypoints.findIndex((x) => x.id === w.id);
  const prev = index > 0 ? plan.places[day.waypoints[index - 1].place] : undefined;
  const nextW = day.waypoints[index + 1];
  const nextPlace = nextW ? plan.places[nextW.place] : undefined;
  const arriving = directionsPanel(`Getting here${prev ? ` · from ${prev.name}` : ''}`, w.getThere, lang);
  const leaving = nextW
    ? directionsPanel(`Getting to your next stop · ${nextPlace?.name ?? nextW.place}`, nextW.getThere, lang)
    : '';
  // Cerrado, enseña el resumen de cómo se llega; si no lo hay, el de cómo se sigue.
  const around = fold('Getting around', arriving + leaving, {
    sum:
      (w.getThere && pick(w.getThere.summary, lang)) ??
      (nextW?.getThere && pick(nextW.getThere.summary, lang) ? `Next: ${pick(nextW.getThere.summary, lang)}` : undefined),
  });
  const audio = audioFold(state, audioOfPlace(plan, w.place));

  return `<div class="screen place" ${areaStyle(areaColor(plan, stay?.area))}>${back}
    ${placeDetail(place, day, lang, stay?.area, {
      under: `<p class="meta">${esc(when)}${esc(travel)}</p>${anchor}${conflict}`,
      notes: w.notes ?? [],
      after: choices ? `<div class="section options"><h2>Pick by mood</h2></div><ul class="spots">${choices}</ul>` : '',
      audio,
      around,
      nearby: nearbySection(plan, route.tripId, day, place),
    })}</div>`;
}

/** Un sitio de la zona que no está (o no sólo) en el plan de ese día. */
export function placeScreen(state: AppState): string {
  const plan = state.plan;
  const route = state.route;
  if (!plan || route.name !== 'place') return NOT_FOUND;
  const day = plan.days.find((d) => d.id === route.dayId);
  const place = plan.places[route.placeId];
  if (!day || !place) return NOT_FOUND;
  const stay = stayOf(plan, day);

  // Se vuelve con el «atrás» del navegador: a un sitio se llega desde la
  // pestaña de sitios o desde las opciones de una parada.
  return `<div class="screen place" ${areaStyle(areaColor(plan, stay?.area))}>
    <div class="bar">${backLink(
      routeHash({ name: 'day', tripId: route.tripId, dayId: day.id, tab: 'places' }),
      'Back',
    )}<span class="eyebrow a">${esc([label(place.category), place.area].filter(Boolean).join(' · '))}</span></div>
    ${placeDetail(place, day, plan.primaryLanguage, stay?.area, {
      under: '',
      notes: [],
      after: '',
      audio: audioFold(state, audioOfPlace(plan, place.id)),
      around: '',
      nearby: nearbySection(plan, route.tripId, day, place),
    })}</div>`;
}

function heroFigure(photo: Photo, lang: string): string {
  const caption = pick(photo.caption, lang);
  return `<figure class="hero"><img src="${esc(photo.src)}" alt="">${
    caption || photo.credit
      ? `<figcaption>${esc(caption ?? '')}${photo.credit ? `<span class="credit">${esc(photo.credit)}</span>` : ''}</figcaption>`
      : ''
  }</figure>`;
}

/**
 * Lo común a parada y sitio: la foto de portada, la descripción, los datos, la
 * lectura larga con las demás fotos repartidas entre sus secciones, y al final,
 * todo plegado y junto: cómo llegar, consejos y «Good to know».
 */
function placeDetail(
  place: Place,
  day: Day,
  lang: string,
  area: string | null | undefined,
  /**
   * `under`: la línea del cuándo. `after`: lo que va abierto tras los datos
   * (las opciones de una comida). `audio`, `around` y `nearby`: sus pliegues.
   */
  extra: { under: string; notes: Note[]; after: string; audio: string; around: string; nearby: string },
): string {
  const photos = photosOf(place);
  const hero = photos[0] ? heroFigure(photos[0], lang) : '';

  const warnings = extra.notes
    .filter((n) => n.type === 'warn')
    .map((n) => `<p class="verdict">${esc(pick(n.text, lang) ?? '')}</p>`)
    .join('');

  const about = pick(place.deep, lang);
  const story = pick(place.story, lang);

  // Las fotos que sobran se reparten entre las secciones del texto, con su pie.
  const figure = (p: Photo) => {
    const caption = pick(p.caption, lang);
    return `<figure><img src="${esc(p.src)}" alt="" loading="lazy"><figcaption>${esc(caption ?? '')}${
      p.credit ? `<span class="credit">${esc(p.credit)}</span>` : ''
    }</figcaption></figure>`;
  };
  let article = '';
  let readSum = '';
  if (story) {
    const rest = photos.slice(1);
    const sections = storySections(story).map((s, i) => s + (rest[i] ? figure(rest[i]) : ''));
    // Si hay más fotos que secciones, las que quedan van al final.
    const tail = rest.slice(sections.length).map(figure).join('');
    // Los minutos de lectura sólo tienen sentido en una lectura larga.
    readSum = story.split(/\s+/).length >= 150 ? `${readingMinutes(story)} min read` : '';
    article = `<article class="story">${sections.join('')}${tail}</article>`;
  } else if (photos.length > 1) {
    article = `<article class="story">${photos.slice(1).map(figure).join('')}</article>`;
  }

  const fineprint = [
    ...extra.notes.filter((n) => n.type !== 'warn').map((n) => `<li>${esc(pick(n.text, lang) ?? '')}</li>`),
    ...(place.facts ?? []).map(
      (f) =>
        `<li>${esc(pick(f.text, lang) ?? '')}${
          f.confidence === 'unverified'
            ? '<span class="badge">unverified</span>'
            : f.source
              ? `<span class="src">${esc(f.source)}</span>`
              : ''
        }</li>`,
    ),
    ...contactItems(place, lang),
    ...(place.links?.guide ? [`<li>Rough Guide: ${esc(place.links.guide)}</li>`] : []),
  ];
  const buttons = actionButtons(place);

  return `${hero}
    <h1>${esc(place.name)}</h1>
    ${place.nameLocal && place.nameLocal !== place.name ? `<p class="meta">${esc(place.nameLocal)}</p>` : ''}
    ${extra.under}
    ${warnings}
    ${about ? clamped(about, 'lead') : ''}
    ${buttons ? `<div class="btns">${buttons}</div>` : ''}
    ${placeFacts(place, day, lang)}
    ${extra.after}
    <div class="sects">
      ${extra.audio}
      ${extra.around}
      ${fold(story ? 'The story' : 'More photos', article, { sum: readSum })}
      ${tipsFold(place.tips, lang)}
      ${goodToKnow(fineprint)}
      ${extra.nearby}
    </div>`;
}

/**
 * Enlace a Google Maps para leer reseñas y ver fotos. Necesita red, y se busca
 * por nombre y zona, no por coordenadas: unas coordenadas abren un punto en el
 * mapa, no la ficha del sitio.
 */
/** Un teléfono tal como lo quiere `tel:`: el + y las cifras, sin espacios ni paréntesis. */
const dial = (phone: string) => phone.replace(/[^\d+]/g, '');

function mapsUrl(place: Place): string | null {
  // Un hueco genérico («comer por aquí») no es un sitio que buscar.
  if (!place.links?.maps && !place.coords && !place.address) return null;
  const name = place.name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
  return (
    place.links?.maps ??
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      [name, place.area].filter(Boolean).join(', '),
    )}`
  );
}

/**
 * El mismo sitio como punto en el mapa, por coordenadas. Es lo que funciona
 * sin red: con la zona descargada en Google Maps, un punto se abre igual,
 * mientras que la búsqueda por nombre de `mapsUrl` no encuentra nada. A cambio
 * no enseña la ficha del sitio, y por eso se ofrecen los dos.
 */
function pinUrl(place: Place): string | null {
  if (!place.coords) return null;
  const [lat, lon] = place.coords;
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
}

/** Los dos botones de mapa: la ficha (con red) y el punto (sin ella). */
function mapButtons(place: Place): string {
  const btn = (url: string | null, text: string) =>
    url && /^https:\/\//.test(url)
      ? `<a class="btn ghost" href="${esc(url)}" target="_blank" rel="noopener">${ICONS.pin} ${text}</a>`
      : '';
  return btn(mapsUrl(place), 'Google Maps') + btn(pinUrl(place), 'Pin (offline)');
}

/** Lo que se pulsa para actuar: el mapa, el pin sin red y llamar. */
function actionButtons(place: Place): string {
  const phone = place.contact?.phone;
  return (
    mapButtons(place) +
    (phone ? `<a class="btn ghost" href="tel:${esc(dial(phone))}">${ICONS.phone} Call</a>` : '')
  );
}

/**
 * Para «Good to know»: la dirección, el teléfono y los enlaces de fuera
 * (Wikipedia y la web oficial, que necesitan red).
 */
function contactItems(place: Place, lang: string): string[] {
  const https = (u: string | null | undefined): u is string => !!u && /^https:\/\//.test(u);
  const link = (url: string, text: string) => `<a href="${esc(url)}" target="_blank" rel="noopener">${text}</a>`;
  const wiki = pick(place.links?.wikipedia, lang);
  const site = place.links?.official ?? place.contact?.url;
  const phone = place.contact?.phone;
  const links = [https(wiki) ? link(wiki, 'Wikipedia') : '', https(site) ? link(site, 'Website') : ''].filter(Boolean);
  return [
    place.address ? `<li>Address: ${esc(place.address)}${place.addressLocal ? `<br>${esc(place.addressLocal)}` : ''}</li>` : '',
    phone ? `<li>Phone: <a href="tel:${esc(dial(phone))}">${esc(phone)}</a></li>` : '',
    links.length ? `<li>${links.join(' · ')}</li>` : '',
  ].filter(Boolean);
}

/** Los datos de consulta rápida. Una fila sólo sale si hay algo que decir. */
function placeFacts(place: Place, day: Day, lang: string): string {
  const rows: string[] = [];

  const windows = windowsFor(place.hours, day.date);
  const allDay = windows?.length === 1 && windows[0][0] === '00:00' && windows[0][1] >= '23:59';
  // Una playa, una excursión reservada o un pueblo no «abren»: sin horario no se dice nada.
  const hasHours = ['temple', 'museum', 'market', 'park', 'food', 'viewpoint'].includes(place.category ?? '');
  if (!windows) {
    if (hasHours) rows.push(`<dt>Open today</dt><dd>unknown</dd>`);
  } else if (!allDay) {
    rows.push(`<dt>Open today</dt><dd>${esc(windows.map((r) => `${r[0]}–${r[1]}`).join(', ') || 'closed')}</dd>`);
  }

  const cost = place.cost;
  if (cost && (cost.adult !== null || cost.child !== null)) {
    const money = (n: number) => `${cost.currency} ${n.toLocaleString('en')}`;
    const parts = [
      cost.adult !== null ? `${cost.adult === 0 ? 'free' : money(cost.adult)} adult` : '',
      cost.child !== null ? `${cost.child === 0 ? 'free' : money(cost.child)} child` : '',
    ].filter(Boolean);
    rows.push(`<dt>Price</dt><dd>${esc(parts.join(' · '))}</dd>`);
  }
  const costNote = pick(cost?.note, lang);

  if (!rows.length && !costNote) return '';
  return `<dl class="facts">${rows.join('')}${costNote ? `<dt></dt><dd class="meta">${esc(costNote)}</dd>` : ''}</dl>`;
}

/* ── Ajustes y spike (§8.4, §12.3) ───────────────────────────────────── */

export const TEXT_SIZES: ReadonlyArray<readonly [number, string]> = [
  [90, 'Small'],
  [100, 'Normal'],
  [115, 'Large'],
  [130, 'Extra large'],
];

export interface SpikeView {
  info: ProbeInfo;
  ranges: ProbeResult | null;
  startedAt: string | null;
  busy: string | null;
}

/**
 * La audioguía se carga aparte del viaje: son cientos de megas y no caben en
 * el archivo. Se eligen todos los archivos de una vez en Archivos (iCloud) y
 * se quedan guardados en el teléfono, como el viaje.
 */
function audioSettings(state: AppState): string {
  const wanted = new Set(state.plans.flatMap((p) => (p.plan.audio ?? []).map((t) => t.file)));
  const have = [...wanted].filter((f) => state.audioFiles.has(f)).length;
  return `<div class="panel">
    <h3>Audio guide</h3>
    <p class="meta">${
      wanted.size
        ? `${have} of ${wanted.size} chapters are on this phone.`
        : `${state.audioFiles.size} audio file${state.audioFiles.size === 1 ? '' : 's'} on this phone. The loaded trip has no audio guide.`
    } Pick all the audio files at once; they stay on the phone and play without a connection.</p>
    <div class="btns"><label class="btn">Load audio files<input type="file" accept="audio/*,.m4a,.mp3" multiple data-act="load-audio" hidden></label>
    ${state.audioFiles.size ? '<button class="btn ghost" data-act="audio-clear">Remove all audio</button>' : ''}</div>
  </div>`;
}

export function settingsScreen(state: AppState, spike: SpikeView): string {
  const s = state.storage;
  const v = verdict(spike.info, s.persisted, spike.ranges, spike.startedAt);
  const tone = v.startsWith('PASSED') ? 'ok' : v.includes('refused') || v.includes('fails') ? 'bad' : '';

  return `<div class="bar">${backLink('#/', 'Trips')}<h1>Settings</h1></div>

  <div class="panel">
    <h3>Text size</h3>
    <div class="acts">${TEXT_SIZES.map(
      ([size, text]) =>
        `<button data-act="text-size" data-size="${size}" aria-pressed="${state.textSize === size}">${text}</button>`,
    ).join('')}</div>
  </div>

  <div class="panel">
    <h3>Storage</h3>
    <dl>
      <dt>Installed</dt><dd>${s.installed ? 'yes' : 'no'}</dd>
      <dt>Persistent</dt><dd>${s.persisted ? 'yes' : 'no'}</dd>
      <dt>Used</dt><dd>${formatBytes(s.usage)}</dd>
      <dt>Quota</dt><dd>${formatBytes(s.quota)}</dd>
    </dl>
    ${s.persisted ? '' : '<button class="btn" data-act="persist">Ask for persistent storage</button>'}
  </div>

  ${
    !SPIKE_ON && !spike.info.exists
      ? ''
      : `<div class="panel">
    <h3>Map storage test</h3>
    <p class="meta">Writes 150 MB, then checks it is still there and can be read in pieces. This decides whether offline maps are possible.</p>
    <dl>
      <dt>File</dt><dd>${spike.info.exists ? formatBytes(spike.info.bytes) : 'none'}</dd>
      <dt>Written</dt><dd>${spike.startedAt ? esc(spike.startedAt.slice(0, 16).replace('T', ' ')) : '—'}</dd>
    </dl>
    <p class="verdict ${tone}">${esc(v)}</p>
    ${
      spike.busy
        ? `<p class="meta">${esc(spike.busy)}</p>`
        : `<div class="btns"><button class="btn" data-act="spike-write">Write 150 MB</button>
           <button class="btn ghost" data-act="spike-verify">Check reading</button>
           ${spike.info.exists ? '<button class="btn ghost" data-act="spike-delete">Delete</button>' : ''}</div>`
    }
  </div>`
  }

  <div class="panel">
    <h3>Simulated clock</h3>
    <p class="meta">Pretend it is another date and time, to try out the countdowns and warnings before the trip.</p>
    <dl>
      <dt>Date</dt><dd><input type="date" data-act="set-date" value="${esc(state.clock.date ?? '')}"></dd>
      <dt>Time</dt><dd><input type="time" data-act="set-time" value="${esc(state.clock.time ?? '')}"></dd>
    </dl>
    ${state.clock.date || state.clock.time ? '<button class="btn ghost" data-act="clock-reset">Back to the real clock</button>' : ''}
  </div>

  ${
    state.updateReady
      ? `<div class="panel">
    <h3>Update</h3>
    <p class="meta">A new version is waiting. It does not install itself during a trip, because reloading mid-day with no connection is the worst moment. You decide when.</p>
    <button class="btn" data-act="update-now">Install it now</button>
  </div>`
      : ''
  }

  ${audioSettings(state)}

  <div class="panel">
    <h3>Data</h3>
    <button class="btn ghost" data-act="seed">Reload the sample trip</button>
  </div>

  <p class="meta">App version ${esc(APP_VERSION)}</p>`;
}
