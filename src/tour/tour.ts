/**
 * El recorrido de un hotel — lo que abre el QR (`tour/?h=<hotel>`).
 *
 * Tres pantallas (bienvenida, plan, parada) y un reproductor al pie que vive
 * fuera de `#app`, para que cambiar de pantalla no corte el sonido. El plan es
 * una línea de tiempo que empieza al pulsar «Start» (ver `run.ts`).
 */
import {
  audiosOf, audioUrl, clock, esc, findHotel, mapsUrl, megabytes, parseRoute, pickLang,
  type Hotel, type Lang, type Tour, type TourAudio, type TourStop,
} from './model.ts';
import { mapHtml, MapView } from './map.ts';
import { FAR, nearest, toMap, whereInTour, type Point } from './place.ts';
import {
  arrive, canRestore, leave, loadRun, newRun, optionOf, progress, restore, skip, suggestSkip, TOLERANCE, undo,
  type Progress, type Row, type Run,
} from './run.ts';

const AUDIO_CACHE = 'tour-audio-v1';

const UI = {
  en: {
    map: 'Map', byTime: 'By time', byPlace: 'By location', follow: 'Follow the tour', goNow: 'Go to now', goHere: 'Go to where I am', zoomIn: 'Zoom in', zoomOut: 'Zoom out',
    here: 'You are here', from: 'from', far: 'You are far from the tour', finding: 'Finding your location…', away: 'away', seemHere: 'It looks like you’re here',
    denied: 'Location is blocked for this page. Allow it in your phone’s settings, or follow by time.', noFix: 'Your location can’t be found right now.',
    howLong: 'How long do you have?', hours: 'hours', see: 'See the plan', resume: 'Continue your tour',
    ifNow: 'If you start now', finishAt: 'you finish around', startNow: 'Start now', late: 'That is late for visits. A shorter tour may suit you better today.',
    door: 'from the hotel', nearby: 'Close by', until: 'until', optional: 'optional', now: 'Now', plan: 'Plan',
    onTime: 'On time', behind: 'behind', ahead: 'ahead', finish: 'Finish around', of: 'of',
    walkingTo: 'Walking to', due: 'You should arrive at', arrived: 'I’ve arrived', youAre: 'You’re at', leaveBy: 'Leave by', toKeep: 'to stay on time', moveOn: 'Time to move on',
    go: 'Go to', finishTour: 'Finish the tour', undo: 'Undo', skipOffer: 'To catch up you could skip', skip: 'Skip', saves: 'saves', skipped: 'Skipped', putBack: 'Put back',
    hereNow: 'I’m here now', endTour: 'End this tour', endSure: 'End this tour and lose its times?', finished: 'Tour finished', took: 'It took you', again: 'Start another tour',
    invites: 'invites you to discover', stops: 'stops', walking: 'min walking', listening: 'min of audio',
    download: 'Download for offline', downloading: 'Downloading…',
    saved: 'Saved on this phone. It works without internet.', failed: 'The download stopped. Check your connection and try again.',
    wifi: 'Best on the hotel Wi-Fi', walk: 'min walk', directions: 'Directions in Google Maps',
    listen: 'Listen', pause: 'Pause', read: 'Read along',
    gone: 'This tour is no longer available', goneText: 'Please ask at your hotel reception.',
    offline: 'We could not load the tour', offlineText: 'Check your internet connection and try again.', retry: 'Try again',
    noAudio: 'This audio could not be loaded. Check your connection.', close: 'Close player', seek: 'Position', back: 'Back 15 seconds',
  },
  es: {
    map: 'Mapa', byTime: 'Por hora', byPlace: 'Por ubicación', follow: 'Seguir el recorrido', goNow: 'Ir a ahora', goHere: 'Ir a donde estoy', zoomIn: 'Acercar', zoomOut: 'Alejar',
    here: 'Estás aquí', from: 'de', far: 'Estás lejos del recorrido', finding: 'Buscando tu ubicación…', away: 'de distancia', seemHere: 'Parece que ya estás aquí',
    denied: 'La ubicación está bloqueada para esta página. Actívala en los ajustes del teléfono o sigue por hora.', noFix: 'Ahora mismo no se encuentra tu ubicación.',
    howLong: '¿Cuánto tiempo tienes?', hours: 'horas', see: 'Ver el plan', resume: 'Seguir con tu recorrido',
    ifNow: 'Si empiezas ahora', finishAt: 'terminas hacia las', startNow: 'Empezar ahora', late: 'Es tarde para las visitas. Quizá hoy te venga mejor un recorrido más corto.',
    door: 'desde el hotel', nearby: 'Muy cerca', until: 'hasta', optional: 'opcional', now: 'Ahora', plan: 'Plan',
    onTime: 'A tu hora', behind: 'de retraso', ahead: 'de adelanto', finish: 'Terminas hacia las', of: 'de',
    walkingTo: 'De camino a', due: 'Deberías llegar a las', arrived: 'Ya he llegado', youAre: 'Estás en', leaveBy: 'Sal antes de las', toKeep: 'para ir a tu hora', moveOn: 'Toca seguir',
    go: 'Ir a', finishTour: 'Terminar el recorrido', undo: 'Deshacer', skipOffer: 'Para recuperar tiempo puedes saltarte', skip: 'Saltar', saves: 'ahorras', skipped: 'Saltada', putBack: 'Recuperar',
    hereNow: 'Estoy aquí', endTour: 'Terminar este recorrido', endSure: '¿Terminar este recorrido y perder sus horas?', finished: 'Recorrido terminado', took: 'Has tardado', again: 'Empezar otro recorrido',
    invites: 'te invita a descubrir', stops: 'paradas', walking: 'min andando', listening: 'min de audio',
    download: 'Descargar para usar sin internet', downloading: 'Descargando…',
    saved: 'Guardado en este teléfono. Funciona sin internet.', failed: 'La descarga se ha parado. Revisa la conexión y vuelve a probar.',
    wifi: 'Mejor con el wifi del hotel', walk: 'min a pie', directions: 'Cómo llegar con Google Maps',
    listen: 'Escuchar', pause: 'Pausa', read: 'Leer el texto',
    gone: 'Este recorrido ya no está disponible', goneText: 'Pregunta en la recepción de tu hotel.',
    offline: 'No hemos podido cargar el recorrido', offlineText: 'Revisa la conexión a internet y vuelve a probar.', retry: 'Volver a probar',
    noAudio: 'No se ha podido cargar este audio. Revisa la conexión.', close: 'Cerrar el reproductor', seek: 'Posición', back: 'Atrás 15 segundos',
  },
} as const;

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  clock: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></g></svg>',
  locate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.500 3.500L3.500 10.600l7.100 2.800 2.800 7.100z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L3 6.500v13.500L9 17.500l6 2.500 6-2.500V4l-6 2.500zM9 4v13.500M15 6.500V20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  food: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16 3c-1.7 1.5-2.5 3.7-2.5 6.5 0 1.8.9 3 2.5 3V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const app = document.getElementById('app')!;
const bar = document.getElementById('player')!;
const bubbles = document.getElementById('bubbles')!;
const audio = new Audio();
audio.preload = 'auto';

let hotel: Hotel;
let tour: Tour;
let lang: Lang = pickLang(read('tour:lang'), navigator.languages);
let run: Run | null = null;
let hours = 0;
let shown = '';
/** Qué se sigue: el reloj o la ubicación. Decide adónde lleva la burbuja. */
let mode: 'time' | 'gps' = 'time';
let gps: 'off' | 'finding' | 'ok' | 'denied' | 'failed' = 'off';
let me: { at: Point; accuracy: number } | null = null;
let watch: number | null = null;
let jumpWhenShown = false;
const view = new MapView();
let playing: string | null = null;
let objectUrl: string | null = null;
let audioFailed = false;
let playToken = 0;
let download: 'no' | 'busy' | 'done' | 'failed' = 'no';
let progressDone = 0;
let worker: Promise<unknown> = Promise.resolve();

const t = () => UI[lang];
const stopOf = (id: string): TourStop => tour.stops.find((s) => s.id === id)!;
const nameOf = (id: string): string => stopOf(id).name[lang];

/* ---------- arranque ---------- */

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* navegación privada */ }
}

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return (await r.json()) as T;
}

async function start(): Promise<void> {
  document.documentElement.lang = lang;
  if ('serviceWorker' in navigator) {
    worker = navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready);
    worker.catch(() => {});
  }
  try {
    const hotels = await json<Record<string, Hotel>>('./data/hotels.json');
    const found = findHotel(hotels, new URLSearchParams(location.search).get('h'));
    if (!found) return message(t().gone, t().goneText);
    hotel = found;
    tour = await json<Tour>(`./data/${hotel.tour}.json`);
  } catch {
    return message(t().offline, t().offlineText, true);
  }
  document.documentElement.style.setProperty('--a', hotel.color);
  run = loadRun(tour, read(runKey()), Date.now());
  hours = run?.hours ?? tour.options[0].hours;
  await checkDownload();
  addEventListener('hashchange', () => {
    render();
    scrollTo(0, 0);
    if (jumpWhenShown) jump(false);
    jumpWhenShown = false;
  });
  addEventListener('scroll', paintBubbles, { passive: true });
  addEventListener('resize', () => view.apply());
  if (run && read('tour:mode') === 'gps') setMode('gps');
  render();
  // La hora avanza sola; con la pantalla bloqueada no, así que también al volver.
  setInterval(refresh, 15_000);
  document.addEventListener('visibilitychange', () => {
    // Con la pantalla apagada el GPS sólo gasta batería.
    if (document.hidden) stopWatch();
    else if (mode === 'gps') startWatch();
    refresh();
  });
}

const runKey = (): string => `tour:run:${tour.id}`;

function setRun(next: Run | null): void {
  run = next;
  if (run) write(runKey(), JSON.stringify(run));
  else try { localStorage.removeItem(runKey()); } catch { /* navegación privada */ }
  render();
}

function message(title: string, text: string, retry = false): void {
  app.innerHTML = `<section class="message"><h1>${esc(title)}</h1><p>${esc(text)}</p>
    ${retry ? `<button class="btn" data-act="reload">${t().retry}</button>` : ''}</section>`;
}

/* ---------- pantallas ---------- */

function render(): void {
  document.title = `${tour.title[lang]} · ${hotel.name}`;
  shown = screen();
  app.innerHTML = shown;
  document.body.classList.toggle('on-map', location.hash === '#/map');
  view.attach(app.querySelector('.map'));
  paint();
  paintMe();
  paintBubbles();
}

/** Repinta sólo si la hora ha cambiado algo de lo que se ve. */
function refresh(): void {
  if (!document.hidden && !view.busy && screen() !== shown) render();
}

function screen(): string {
  const route = parseRoute(location.hash, tour.stops.map((s) => s.id));
  return route.name === 'welcome' ? welcome() : route.name === 'plan' ? plan() : route.name === 'map' ? map() : stop(route.id);
}

const langs = (): string => `<div class="langs" role="group" aria-label="Language">${(['es', 'en'] as const)
  .map((l) => `<button data-act="lang" data-lang="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('')}</div>`;

const top = (href: string, label: string): string =>
  `<header class="top"><a class="back" href="${href}">${ICON.back}<span>${esc(label)}</span></a>${langs()}</header>`;

const at = (ms: number): string => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const span = (ms: number): string => {
  const m = Math.max(0, Math.round(ms / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

const now = (): Progress => progress(tour, run ?? newRun(hours, Date.now()), hotel.walkToFirst, Date.now());

function welcome(): string {
  const p = progress(tour, newRun(hours, Date.now()), hotel.walkToFirst, Date.now());
  const walk = p.rows.reduce((n, r) => n + r.walk, 0);
  const choose = `<h2 id="how">${t().howLong}</h2>
    <div class="options" role="group" aria-labelledby="how">${tour.options.map((o) => `<button data-act="hours" data-h="${o.hours}" aria-pressed="${o.hours === hours}">
      <strong>${o.hours}</strong> ${t().hours}<small>${o.steps.length} ${t().stops}</small></button>`).join('')}</div>
    <p class="sum">${walk} ${t().walking} · ${t().ifNow}, ${t().finishAt} ${at(p.end)}</p>
    <a class="btn" href="#/plan">${t().see}</a>`;
  return `<section class="cover">${langs()}
      <p class="hotel">${esc(hotel.name)}</p>
      <p class="invites">${t().invites}</p>
      <h1>${esc(tour.title[lang])}</h1></section>
    ${run ? `<a class="btn resume" href="#/plan">${t().resume}</a>` : choose}
    <div id="download">${downloadBox()}</div>`;
}

function downloadBox(): string {
  if (download === 'done') return `<p class="ok" role="status">✓ ${t().saved}</p>`;
  if (download === 'busy') return `<div role="status"><p class="hint">${t().downloading}</p><progress max="1" value="${progressDone}"></progress></div>`;
  const size = megabytes(audiosOf(tour, lang).reduce((n, a) => n + a.bytes, 0));
  return `<button class="btn ghost" data-act="download">${t().download} · ${size}</button>
    <p class="hint${download === 'failed' ? ' bad' : ''}" role="status">${download === 'failed' ? t().failed : t().wifi}</p>`;
}

/** La línea de tiempo: con horas de verdad si se ha empezado; si no, las de empezar ahora. */
function plan(): string {
  const p = now();
  const title = `<h1>${esc(tour.title[lang])}</h1>`;
  const head = !run
    ? `${title}<p class="sum">${optionOf(tour, hours).hours} ${t().hours} · ${t().ifNow}, ${t().finishAt} ${at(p.end)}</p>
       ${new Date(p.end).getHours() >= 21 || new Date(p.end).getHours() < 8 ? `<p class="offer">${t().late}</p>` : ''}
       <button class="btn" data-act="start">${ICON.play}<span>${t().startNow}</span></button>`
    : status(p);
  const rows: string[] = [];
  let line = !run || p.done;
  const where = mode === 'gps' && me ? whereInTour(tour, p.rows.filter((r) => r.state !== 'skipped').map((r) => r.step.stop), me.at) : null;
  const hereLine = where && !where.far
    ? `<li class="nowline hereline">${t().here} · ${metres(where.metres)} ${t().from} ${esc(nameOf(where.near))}</li>` : '';
  for (const r of p.rows) {
    if (hereLine && where!.before === r.step.stop) rows.push(hereLine);
    if (!line && (r.state === 'next' || r.state === 'later')) {
      rows.push(`<li class="nowline">${t().now} · ${at(Date.now())}</li>`);
      line = true;
    }
    rows.push(row(r));
  }
  if (hereLine && where!.before === null) rows.push(hereLine);
  if (!line) rows.push(`<li class="nowline">${t().now} · ${at(Date.now())}</li>`);
  return `${top('#/', hotel.name)}${head}${p.done ? '' : follow()}<ol class="tl">${rows.join('')}</ol>
    ${run && !p.done ? `<button class="link" data-act="end">${t().endTour}</button>` : ''}`;
}

const metres = (m: number): string => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`);

/** El interruptor: seguir por la hora o por la ubicación. */
function follow(): string {
  const button = (m: typeof mode, icon: string, label: string) =>
    `<button data-act="mode" data-m="${m}" aria-pressed="${mode === m}" aria-label="${label}">${icon}<span>${label}</span></button>`;
  const far = mode === 'gps' && me ? nearest(tour, tour.stops.map((s) => s.id), me.at) : null;
  const note = mode !== 'gps' ? ''
    : gps === 'denied' ? t().denied : gps === 'failed' && !me ? t().noFix : !me ? t().finding
    : far!.metres > FAR ? `${t().far} · ${metres(far!.metres)}` : '';
  return `<div class="follow" role="group" aria-label="${t().follow}">${button('time', ICON.clock, t().byTime)}${button('gps', ICON.locate, t().byPlace)}</div>
    ${note ? `<p class="hint gps-note" role="status">${note}</p>` : ''}`;
}

function map(): string {
  const p = now();
  return `<div class="maptop"><a class="back" href="#/plan">${ICON.back}<span>${t().plan}</span></a>${langs()}${follow()}</div>${mapHtml(tour, p, lang, !!run)}
    <div class="zoom"><button data-act="zoom" data-k="1.600" aria-label="${t().zoomIn}">+</button><button data-act="zoom" data-k="0.625" aria-label="${t().zoomOut}">−</button></div>`;
}

const walkText = (r: Row): string => {
  const first = optionOf(tour, run?.hours ?? hours).steps[0].stop === r.step.stop;
  return r.walk === 0 ? t().nearby : `${r.walk} ${t().walk}${first ? ` ${t().door}` : ''}`;
};

function row(r: Row): string {
  const s = stopOf(r.step.stop);
  const n = optionOf(tour, run?.hours ?? hours).steps.indexOf(r.step) + 1;
  const icon = r.state === 'past' ? ICON.check : s.kind === 'break' ? ICON.food : String(n);
  const off = r.state === 'skipped';
  return `<li class="${r.state}${s.kind ? ' break' : ''}"${r.state === 'here' ? ' aria-current="step"' : ''}>
    <div class="t">${off ? '' : `${at(r.arrive)}<small>${t().until} ${at(r.leave)}</small>`}</div>
    <div class="ic">${icon}</div>
    <div class="body"><a class="name" href="#/stop/${s.id}">${esc(s.name[lang])}</a>
      <p class="how">${off ? t().skipped : walkText(r)}${!off && r.step.optional && r.state !== 'past' ? ` · ${t().optional}` : ''}</p>
      ${off && run && canRestore(tour, run, s.id) ? `<button class="mini" data-act="restore" data-id="${s.id}">${t().putBack}</button>` : ''}
    </div></li>`;
}

function pace(p: Progress): string {
  const late = p.delay > TOLERANCE;
  const early = p.delay < -TOLERANCE;
  const text = late ? `${span(p.delay)} ${t().behind}` : early ? `${span(-p.delay)} ${t().ahead}` : t().onTime;
  return `<span class="pace${late ? ' late' : ''}">${text}</span>`;
}

/** Cómo se va y qué toca hacer: arriba del plan y en la página de la parada. */
function status(p: Progress): string {
  if (!run) return '';
  const past = p.rows.filter((r) => r.state === 'past');
  if (p.done) {
    const end = Math.max(run.startedAt, ...past.map((r) => r.leave));
    return `<section class="status"><h1>${t().finished}</h1><p>${t().took} ${span(end - run.startedAt)} · ${past.length} ${t().stops}</p>
      <button class="btn" data-act="new">${t().again}</button>${undoButton()}</section>`;
  }
  let what: string;
  let act: string;
  if (p.current) {
    // Salir justo a esta hora deja el final en la hora prometida.
    const by = p.current.leave - p.delay;
    what = `<h2>${t().youAre} ${esc(nameOf(p.current.step.stop))}</h2>
      <p>${by > Date.now() ? `${t().leaveBy} <strong>${at(by)}</strong> ${t().toKeep}` : t().moveOn}</p>`;
    act = `<button class="btn" data-act="leave">${p.next ? `${t().go} ${esc(nameOf(p.next.step.stop))} · ${walkText(p.next)}` : t().finishTour}</button>`;
  } else {
    what = `<h2>${t().walkingTo} ${esc(nameOf(p.next!.step.stop))}</h2><p>${t().due} <strong>${at(p.next!.arrive)}</strong>${closeness(p.next!.step.stop)}</p>`;
    act = `<button class="btn" data-act="arrive" data-id="${p.next!.step.stop}">${t().arrived}</button>
      <a class="btn ghost" href="${mapsUrl(stopOf(p.next!.step.stop).coords)}" target="_blank" rel="noopener">${t().directions}</a>`;
  }
  const offer = suggestSkip(tour, run, hotel.walkToFirst, Date.now());
  return `<section class="status"><div class="line">${pace(p)}<span>${t().finish} ${at(p.end)}</span></div>
    ${what}${act}
    ${offer ? `<div class="offer"><p>${t().skipOffer} ${esc(nameOf(offer.stop))} · ${t().saves} ${span(offer.saves)}</p>
      <button class="mini" data-act="skip" data-id="${offer.stop}">${t().skip}</button></div>` : ''}
    ${undoButton()}</section>`;
}

/** Con la ubicación puesta, a cuánto queda; muy cerca, se le sugiere que marque la llegada. */
function closeness(id: string): string {
  if (mode !== 'gps' || !me) return '';
  const m = nearest(tour, [id], me.at).metres;
  if (m > FAR) return '';
  return m <= 80 + Math.min(me.accuracy, 60) ? `<br><strong class="near">${t().seemHere}</strong>` : ` · ${metres(m)} ${t().away}`;
}

const undoButton = (): string => (run?.undo ? `<button class="link" data-act="undo">${t().undo}</button>` : '');

function stop(id: string): string {
  const s = stopOf(id);
  const p = now();
  const r = p.rows.find((x) => x.step.stop === id);
  // La acción que toca sólo sale en su parada; en las demás, «estoy aquí».
  const mine = run && r && (r.state === 'here' || (r.state === 'next' && !p.current));
  const jump = run && r && !mine && (r.state === 'next' || r.state === 'later');
  return `${top('#/plan', t().plan)}
    ${r && r.state !== 'skipped' ? `<p class="eyebrow">${at(r.arrive)} – ${at(r.leave)}</p>` : ''}
    <h1>${esc(s.name[lang])}</h1><p class="teaser">${esc(s.teaser[lang])}</p>
    ${s.audio ? `<button class="btn play${mine ? ' ghost' : ''}" data-act="play" data-id="${id}"></button>` : ''}
    <p class="hint bad" id="audio-error" role="status"></p>
    ${mine ? status(p) : `<a class="btn ghost" href="${mapsUrl(s.coords)}" target="_blank" rel="noopener">${t().directions}</a>`}
    ${jump ? `<button class="link" data-act="arrive" data-id="${id}">${t().hereNow}</button>` : ''}
    ${s.audio ? `<h2>${t().read}</h2>` : ''}<div class="script">${s.script[lang].split('\n\n').map((x) => `<p>${esc(x)}</p>`).join('')}</div>`;
}

/* ---------- audio ---------- */

/** Lo descargado sale de la caché como blob: Safari no acepta audio de otro modo sin red. */
async function source(a: TourAudio): Promise<string> {
  try {
    const hit = await caches.match(audioUrl(a));
    if (hit) return (objectUrl = URL.createObjectURL(await hit.blob()));
  } catch { /* sin caché: se pide a la red */ }
  return audioUrl(a);
}

function release(): void {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
}

async function play(id: string): Promise<void> {
  if (playing === id && !audioFailed) {
    if (audio.paused) await audio.play().catch(() => {});
    else audio.pause();
    return;
  }
  const s = stopOf(id);
  if (!s.audio) return;
  const token = ++playToken;
  audio.pause();
  release();
  playing = id;
  audioFailed = false;
  const src = await source(s.audio[lang]);
  if (token !== playToken) return;
  audio.src = src;
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: s.name[lang], artist: hotel.name, album: tour.title[lang] });
  }
  paint();
  await audio.play().catch(() => {});
}

function stopAudio(): void {
  playToken++;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  release();
  playing = null;
  audioFailed = false;
  paint();
}

/** Pinta el botón de la parada y la barra del pie sin rehacer la pantalla. */
function paint(): void {
  const running = playing !== null && !audioFailed && !audio.paused;
  const button = app.querySelector<HTMLButtonElement>('.play');
  if (button) {
    const id = button.dataset.id!;
    const mine = running && playing === id;
    button.innerHTML = `${mine ? ICON.pause : ICON.play}<span>${mine ? t().pause : t().listen} · ${clock(stopOf(id).audio![lang].seconds)}</span>`;
    document.getElementById('audio-error')!.textContent = audioFailed && playing === id ? t().noAudio : '';
  }
  bar.hidden = playing === null || audioFailed;
  document.body.classList.toggle('with-player', !bar.hidden);
  if (playing === null || bar.hidden) return;
  if (bar.dataset.for !== `${playing}${lang}`) {
    bar.dataset.for = `${playing}${lang}`;
    bar.innerHTML = `<button class="toggle" data-act="toggle"></button>
      <div class="mid"><a href="#/stop/${playing}">${esc(nameOf(playing))}</a>
      <input type="range" min="0" max="1000" value="0" aria-label="${t().seek}"></div>
      <span class="time"></span><button data-act="rewind" aria-label="${t().back}">−15</button>
      <button data-act="close" aria-label="${t().close}">✕</button>`;
  }
  const toggle = bar.querySelector<HTMLButtonElement>('.toggle')!;
  toggle.innerHTML = running ? ICON.pause : ICON.play;
  toggle.setAttribute('aria-label', running ? t().pause : t().listen);
  tick();
}

function tick(): void {
  if (playing === null || bar.hidden) return;
  const total = length();
  bar.querySelector<HTMLInputElement>('input')!.value = String(total ? (audio.currentTime / total) * 1000 : 0);
  bar.querySelector('.time')!.textContent = clock(total - audio.currentTime);
}

const length = (): number =>
  Number.isFinite(audio.duration) ? audio.duration : playing === null ? 0 : stopOf(playing).audio![lang].seconds;

for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, paint);
audio.addEventListener('timeupdate', tick);
audio.addEventListener('error', () => {
  if (playing === null || !audio.getAttribute('src')) return;
  audioFailed = true;
  paint();
});
bar.addEventListener('input', (e) => {
  audio.currentTime = (Number((e.target as HTMLInputElement).value) / 1000) * length();
});

/* ---------- dónde y cuándo ---------- */

function setMode(next: typeof mode): void {
  mode = next;
  write('tour:mode', mode);
  if (mode === 'gps') startWatch();
  else { stopWatch(); gps = 'off'; me = null; }
}

/** La posición se queda en el teléfono: sólo se usa para pintarla. */
function startWatch(): void {
  if (watch !== null) return;
  if (!('geolocation' in navigator)) { gps = 'failed'; return; }
  if (!me) gps = 'finding';
  watch = navigator.geolocation.watchPosition(
    ({ coords }) => {
      const first = !me;
      gps = 'ok';
      me = { at: [coords.latitude, coords.longitude], accuracy: coords.accuracy };
      refresh();
      paintMe();
      paintBubbles();
      if (first && location.hash === '#/map') jump(true);
    },
    (e) => {
      gps = e.code === e.PERMISSION_DENIED ? 'denied' : 'failed';
      if (gps === 'denied') { me = null; stopWatch(); }
      refresh();
      paintMe();
    },
    { enableHighAccuracy: true, maximumAge: 10_000, timeout: 30_000 },
  );
}

function stopWatch(): void {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  watch = null;
}

/** El punto azul de la lámina. */
function paintMe(): void {
  const dot = app.querySelector<SVGGElement>('#me');
  if (!dot) return;
  const show = mode === 'gps' && !!me && nearest(tour, tour.stops.map((s) => s.id), me.at).metres <= FAR;
  dot.toggleAttribute('hidden', !show);
  if (show) dot.setAttribute('transform', `translate(${toMap(tour, me!.at).join(' ')})`);
}

/** El sitio de la lámina al que lleva la burbuja: el punto azul o la parada que toca. */
function mapTarget(): Point | null {
  if (mode === 'gps') return me && nearest(tour, tour.stops.map((s) => s.id), me.at).metres <= FAR ? toMap(tour, me.at) : null;
  const p = now();
  const row = p.current ?? p.next;
  return row ? stopOf(row.step.stop).map : null;
}

const lineShown = (): HTMLElement | null => app.querySelector(mode === 'gps' ? '.hereline' : '.nowline:not(.hereline)');

/** Lleva al momento o al lugar: en el mapa lo centra; en lo demás, abre el plan por esa línea. */
function jump(smooth: boolean): void {
  if (location.hash === '#/map') {
    const to = mapTarget();
    if (to) view.focus(to);
    return;
  }
  const line = lineShown();
  if (line) scrollTo({ top: line.getBoundingClientRect().top + scrollY - innerHeight * 0.4, behavior: smooth ? 'smooth' : 'auto' });
}

function paintBubbles(): void {
  const on = parseRoute(location.hash, tour.stops.map((s) => s.id)).name;
  const live = !!run && !now().done;
  let go = on === 'map' ? !!mapTarget() && (live || mode === 'gps') : on === 'stop' && (live || mode === 'gps');
  if (on === 'plan') {
    // Si la línea ya está a la vista, la burbuja sobra.
    const box = lineShown()?.getBoundingClientRect();
    go = !!box && (box.bottom < 0 || box.top > innerHeight);
  }
  const html = on === 'welcome' ? '' : `${go ? `<button data-act="jump" aria-label="${mode === 'gps' ? t().goHere : t().goNow}">${mode === 'gps' ? ICON.locate : ICON.clock}</button>` : ''}
    ${on === 'map' ? '' : `<a href="#/map" aria-label="${t().map}">${ICON.map}</a>`}`;
  if (bubbles.dataset.html !== html) {
    bubbles.dataset.html = html;
    bubbles.innerHTML = html;
  }
}

/* ---------- descarga ---------- */

async function checkDownload(): Promise<void> {
  try {
    const cache = await caches.open(AUDIO_CACHE);
    const hits = await Promise.all(audiosOf(tour, lang).map((a) => cache.match(audioUrl(a))));
    download = hits.every(Boolean) ? 'done' : 'no';
  } catch {
    download = 'no';
  }
}

function paintDownload(): void {
  const box = document.getElementById('download');
  if (box) box.innerHTML = downloadBox();
}

async function downloadAll(): Promise<void> {
  if (download === 'busy') return;
  const wanted = lang;
  const files = audiosOf(tour, wanted);
  const total = files.reduce((n, a) => n + a.bytes, 0);
  let done = 0;
  let result: typeof download = 'done';
  download = 'busy';
  progressDone = 0;
  paintDownload();
  try {
    // Sin el service worker la página no se abriría sin red: se espera a que esté.
    if (!('serviceWorker' in navigator)) throw new Error('sin service worker');
    await worker;
    const cache = await caches.open(AUDIO_CACHE);
    for (const a of files) {
      if (!(await cache.match(audioUrl(a)))) {
        const r = await fetch(audioUrl(a));
        if (!r.ok) throw new Error(String(r.status));
        await cache.put(audioUrl(a), r);
      }
      done += a.bytes;
      progressDone = done / total;
      if (wanted === lang) paintDownload();
    }
  } catch {
    result = 'failed';
  }
  download = result;
  if (wanted !== lang) await checkDownload();
  paintDownload();
}

/* ---------- toques ---------- */

document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-act]');
  if (!el) return;
  switch (el.dataset.act) {
    case 'reload': return location.reload();
    case 'play': return void play(el.dataset.id!);
    case 'mode':
      setMode(el.dataset.m as typeof mode);
      render();
      return jump(true);
    case 'zoom': return view.zoom(Number(el.dataset.k));
    case 'jump':
      if (location.hash === '#/map' || location.hash === '#/plan') return jump(true);
      jumpWhenShown = true;
      return goTo('#/plan');
    case 'hours': hours = Number(el.dataset.h); return render();
    case 'start': setRun(newRun(hours, Date.now())); return scrollTo(0, 0);
    case 'arrive': setRun(arrive(tour, run!, el.dataset.id!, Date.now())); return goTo(`#/stop/${el.dataset.id}`);
    case 'leave': {
      setRun(leave(run!, Date.now()));
      const next = now().next;
      return goTo(next ? `#/stop/${next.step.stop}` : '#/plan');
    }
    case 'skip': return setRun(skip(run!, el.dataset.id!));
    case 'restore': return setRun(restore(run!, el.dataset.id!));
    case 'undo': setRun(undo(run!)); return goTo('#/plan');
    case 'end': if (confirm(t().endSure)) { setRun(null); goTo('#/'); } return;
    case 'new': setRun(null); return goTo('#/');
    case 'toggle': return void (playing !== null && play(playing));
    case 'rewind': audio.currentTime = Math.max(0, audio.currentTime - 15); return;
    case 'close': return stopAudio();
    case 'download': return void downloadAll();
    case 'lang': return void setLang(el.dataset.lang as Lang);
  }
});

function goTo(hash: string): void {
  if (location.hash === hash) scrollTo(0, 0);
  else location.hash = hash;
}

async function setLang(next: Lang): Promise<void> {
  if (next === lang) return;
  lang = next;
  write('tour:lang', lang);
  document.documentElement.lang = lang;
  stopAudio();
  if (download !== 'busy') await checkDownload();
  render();
}

void start();
