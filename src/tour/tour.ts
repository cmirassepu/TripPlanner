/**
 * El recorrido de un hotel — lo que abre el QR (`tour/?h=<hotel>`).
 *
 * Tres pantallas (bienvenida, paradas, parada) y un reproductor al pie que
 * vive fuera de `#app`, para que cambiar de pantalla no corte el sonido.
 */
import {
  audiosOf, audioUrl, clock, esc, findHotel, mapsUrl, megabytes, parseRoute, pickLang,
  type Hotel, type Lang, type Tour, type TourAudio,
} from './model.ts';

const AUDIO_CACHE = 'tour-audio-v1';

const UI = {
  en: {
    invites: 'invites you to discover', stops: 'stops', walking: 'min walking', listening: 'min of audio',
    start: 'Start the tour', download: 'Download for offline', downloading: 'Downloading…',
    saved: 'Saved on this phone. It works without internet.', failed: 'The download stopped. Check your connection and try again.',
    wifi: 'Best on the hotel Wi-Fi', all: 'All stops', stop: 'Stop', walk: 'min walk', directions: 'Directions in Google Maps',
    next: 'Next stop', end: 'That was the last stop. Enjoy Seville!', listen: 'Listen', pause: 'Pause', read: 'Read along',
    gone: 'This tour is no longer available', goneText: 'Please ask at your hotel reception.',
    offline: 'We could not load the tour', offlineText: 'Check your internet connection and try again.', retry: 'Try again',
    noAudio: 'This audio could not be loaded. Check your connection.', close: 'Close player', seek: 'Position', back: 'Back 15 seconds',
  },
  es: {
    invites: 'te invita a descubrir', stops: 'paradas', walking: 'min andando', listening: 'min de audio',
    start: 'Empezar el recorrido', download: 'Descargar para usar sin internet', downloading: 'Descargando…',
    saved: 'Guardado en este teléfono. Funciona sin internet.', failed: 'La descarga se ha parado. Revisa la conexión y vuelve a probar.',
    wifi: 'Mejor con el wifi del hotel', all: 'Todas las paradas', stop: 'Parada', walk: 'min a pie', directions: 'Cómo llegar con Google Maps',
    next: 'Siguiente parada', end: 'Era la última parada. ¡Disfruta de Sevilla!', listen: 'Escuchar', pause: 'Pausa', read: 'Leer el texto',
    gone: 'Este recorrido ya no está disponible', goneText: 'Pregunta en la recepción de tu hotel.',
    offline: 'No hemos podido cargar el recorrido', offlineText: 'Revisa la conexión a internet y vuelve a probar.', retry: 'Volver a probar',
    noAudio: 'No se ha podido cargar este audio. Revisa la conexión.', close: 'Cerrar el reproductor', seek: 'Posición', back: 'Atrás 15 segundos',
  },
} as const;

const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

const app = document.getElementById('app')!;
const bar = document.getElementById('player')!;
const audio = new Audio();
audio.preload = 'auto';

let hotel: Hotel;
let tour: Tour;
let lang: Lang = pickLang(read('tour:lang'), navigator.languages);
let playing: number | null = null;
let objectUrl: string | null = null;
let audioFailed = false;
let playToken = 0;
let download: 'no' | 'busy' | 'done' | 'failed' = 'no';
let progress = 0;
let worker: Promise<unknown> = Promise.resolve();

const t = () => UI[lang];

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
  await checkDownload();
  addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
  render();
}

function message(title: string, text: string, retry = false): void {
  app.innerHTML = `<section class="message"><h1>${esc(title)}</h1><p>${esc(text)}</p>
    ${retry ? `<button class="btn" data-act="reload">${t().retry}</button>` : ''}</section>`;
}

/* ---------- pantallas ---------- */

function render(): void {
  const route = parseRoute(location.hash, tour.stops.length);
  document.title = `${tour.title[lang]} · ${hotel.name}`;
  app.innerHTML = route.name === 'welcome' ? welcome() : route.name === 'list' ? list() : stop(route.index);
  paint();
}

const langs = (): string => `<div class="langs" role="group" aria-label="Language">${(['es', 'en'] as const)
  .map((l) => `<button data-act="lang" data-lang="${l}" aria-pressed="${l === lang}">${l.toUpperCase()}</button>`).join('')}</div>`;

const top = (href: string, label: string): string =>
  `<header class="top"><a class="back" href="${href}">${ICON.back}<span>${esc(label)}</span></a>${langs()}</header>`;

function welcome(): string {
  const walk = tour.stops.reduce((n, s) => n + (s.walk ?? 0), 0);
  const listen = Math.round(audiosOf(tour, lang).reduce((n, a) => n + a.seconds, 0) / 60);
  return `<section class="cover">${langs()}
      <p class="hotel">${esc(hotel.name)}</p>
      <p class="invites">${t().invites}</p>
      <h1>${esc(tour.title[lang])}</h1></section>
    <p class="sum">${tour.stops.length} ${t().stops} · ${walk} ${t().walking} · ${listen} ${t().listening}</p>
    <a class="btn" href="#/stops">${t().start}</a>
    <div id="download">${downloadBox()}</div>`;
}

function downloadBox(): string {
  if (download === 'done') return `<p class="ok" role="status">✓ ${t().saved}</p>`;
  if (download === 'busy') return `<div role="status"><p class="hint">${t().downloading}</p><progress max="1" value="${progress}"></progress></div>`;
  const size = megabytes(audiosOf(tour, lang).reduce((n, a) => n + a.bytes, 0));
  return `<button class="btn ghost" data-act="download">${t().download} · ${size}</button>
    <p class="hint${download === 'failed' ? ' bad' : ''}" role="status">${download === 'failed' ? t().failed : t().wifi}</p>`;
}

function list(): string {
  return `${top('#/', hotel.name)}<h1>${esc(tour.title[lang])}</h1><ol class="stops">${tour.stops
    .map((s, i) => `<li>${s.walk === null ? '' : `<p class="walk">${s.walk} ${t().walk}</p>`}
      <a href="#/stop/${i + 1}"><span class="n">${i + 1}</span><span class="txt"><strong>${esc(s.name[lang])}</strong>
      <span>${esc(s.teaser[lang])}</span></span>${s.audio ? `<span class="len">${clock(s.audio[lang].seconds)}</span>` : ''}</a></li>`)
    .join('')}</ol>`;
}

function stop(i: number): string {
  const s = tour.stops[i];
  const next = tour.stops[i + 1];
  return `${top('#/stops', t().all)}
    <p class="eyebrow">${t().stop} ${i + 1} / ${tour.stops.length}</p>
    <h1>${esc(s.name[lang])}</h1><p class="teaser">${esc(s.teaser[lang])}</p>
    ${s.audio ? `<button class="btn play" data-act="play" data-i="${i}"></button>` : ''}
    <p class="hint bad" id="audio-error" role="status"></p>
    <a class="btn ghost" href="${mapsUrl(s.coords)}" target="_blank" rel="noopener">${t().directions}</a>
    <h2>${t().read}</h2><div class="script">${s.script[lang].split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')}</div>
    ${next
      ? `<a class="next" href="#/stop/${i + 2}"><span class="eyebrow">${t().next} · ${next.walk} ${t().walk}</span><strong>${esc(next.name[lang])}</strong></a>`
      : `<p class="end">${t().end}</p>`}`;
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

async function play(i: number): Promise<void> {
  if (playing === i && !audioFailed) {
    if (audio.paused) await audio.play().catch(() => {});
    else audio.pause();
    return;
  }
  const s = tour.stops[i];
  if (!s.audio) return;
  const token = ++playToken;
  audio.pause();
  release();
  playing = i;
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
    const i = Number(button.dataset.i);
    const mine = running && playing === i;
    button.innerHTML = `${mine ? ICON.pause : ICON.play}<span>${mine ? t().pause : t().listen} · ${clock(tour.stops[i].audio![lang].seconds)}</span>`;
    document.getElementById('audio-error')!.textContent = audioFailed && playing === i ? t().noAudio : '';
  }
  bar.hidden = playing === null || audioFailed;
  document.body.classList.toggle('with-player', !bar.hidden);
  if (playing === null || bar.hidden) return;
  if (bar.dataset.for !== `${playing}${lang}`) {
    bar.dataset.for = `${playing}${lang}`;
    bar.innerHTML = `<button class="toggle" data-act="toggle"></button>
      <div class="mid"><a href="#/stop/${playing + 1}">${esc(tour.stops[playing].name[lang])}</a>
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
  Number.isFinite(audio.duration) ? audio.duration : playing === null ? 0 : tour.stops[playing].audio![lang].seconds;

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
  progress = 0;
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
      progress = done / total;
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
    case 'play': return void play(Number(el.dataset.i));
    case 'toggle': return void (playing !== null && play(playing));
    case 'rewind': audio.currentTime = Math.max(0, audio.currentTime - 15); return;
    case 'close': return stopAudio();
    case 'download': return void downloadAll();
    case 'lang': return void setLang(el.dataset.lang as Lang);
  }
});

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
