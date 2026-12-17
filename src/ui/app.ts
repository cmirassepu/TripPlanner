/**
 * Punto de entrada de la app.
 *
 * Un render completo por cambio de estado. Con once paradas en pantalla es
 * instantáneo y ahorra todo un framework, que en una app que se cachea entera
 * se paga en megas justo cuando no hay red. Lo único que hay que cuidar a mano
 * es la posición del scroll, porque `innerHTML` la pierde.
 */

import { openDb, savePlan, allPlans, saveJournal, loadJournal, saveAudio, loadAudio, audioNames, clearAudio, loadChecks, saveChecks, loadExpenses, saveExpenses, loadNotes, saveNotes } from '../store/db.ts';
import { addExpense, removeExpense, updateExpense, type ExpenseState } from '../core/expenses.ts';
import { formatClock } from '../core/time.ts';
import { addNote, editNote, removeNote, markBackedUp, journalText, journalFileName, type NoteState } from '../core/notes.ts';
import { computeSchedule } from '../core/schedule.ts';
import { toggle, addItem, removeItem, clearTicks, moveItem, setHideDone, type ChecklistState } from '../core/checklists.ts';
import { initPlayer, playTrack } from './player.ts';
import { HOME_CURRENCY, formatMoney, ecbUrl, rateFromEcb, readRate, rateKey, rateIsStale, parseAmount, plainAmount, toHome, toLocal, type Rate } from '../core/money.ts';
import { ICONS } from './icons.ts';
import { storageStatus, requestPersistence } from '../store/install.ts';
import { emptyJournal } from '../journal/types.ts';
import {
  parseRoute,
  routeHash,
  neighbours,
  today,
  nowMinutes,
  type AppState,
  type SimulatedClock,
  type NearbyFilter,
} from './state.ts';
import {
  libraryScreen,
  tripScreen,
  dayScreen,
  stopScreen,
  placeScreen,
  bookingsScreen,
  passScreen,
  passportScreen,
  listsScreen,
  listScreen,
  moneyScreen,
  hotelScreen,
  settingsScreen,
  symbolOf,
  type SpikeView,
} from './screens.ts';
import { writeProbe, verifyRanges, probeInfo, deleteProbe } from '../spike/opfs.ts';
import type { TripFile } from '../model/types.ts';
import { validateFile } from '../validate/validate.ts';

const CLOCK_KEY = 'guia-viaje:clock';
const SHOW_PAST_KEY = 'guia-viaje:bookings-show-past';
const HIDE_SPENT_KEY = 'guia-viaje:hide-expenses';
const SPIKE_KEY = 'guia-viaje:spike-started';
const TEXT_SIZE_KEY = 'guia-viaje:text-size';

let db: IDBDatabase;
let state: AppState;
let spike: SpikeView = { info: { exists: false, bytes: 0, modified: null }, ranges: null, startedAt: null, busy: null };

/* ── Arranque ────────────────────────────────────────────────────────── */

async function boot(): Promise<void> {
  try {
    await start();
  } catch (error) {
    fatal(error);
  }
}

/**
 * Si los datos no se pueden abrir, se dice y se ofrece recargar. Sin esto la
 * pantalla se quedaba en «Loading…» para siempre, que en el viaje es lo mismo
 * que no tener app y además no explica nada.
 */
function fatal(error: unknown): void {
  console.error(error);
  const root = document.getElementById('app')!;
  root.innerHTML = `<p class="empty">The app could not open its saved data.<br>Close it completely and open it again, or tap Reload.</p>
    <div class="btns" style="justify-content:center"><button class="btn" id="reload">Reload</button></div>`;
  document.getElementById('reload')?.addEventListener('click', () => location.reload());
}

async function start(): Promise<void> {
  db = await openDb();

  state = {
    route: parseRoute(location.hash),
    plans: [],
    plan: null,
    journal: null,
    storage: await storageStatus(),
    alert: { level: 'green' },
    clock: loadClock(),
    textSize: Number(localStorage.getItem(TEXT_SIZE_KEY)) || 100,
    nearby: 'all',
    nearbySort: 'hotel',
    position: null,
    mapOpen: false,
    flash: null,
    updateReady: false,
    audioFiles: new Set(await audioNames(db).catch(() => [])),
    audioNow: null,
    checks: null,
    rate: null,
    rateLoading: false,
    money: { amount: '', side: 'local' },
    expenses: null,
    notes: null,
    showPast: localStorage.getItem(SHOW_PAST_KEY) === '1',
    hideSpent: localStorage.getItem(HIDE_SPENT_KEY) === '1',
  };

  initPlayer({
    tracks: () => state.plan?.audio ?? [],
    blob: async (file) => (await loadAudio(db, file))?.blob,
    has: (file) => state.audioFiles.has(file),
    changed: (file) => {
      state.audioNow = file;
      render();
    },
    error: (message) => {
      state.flash = message;
      render();
    },
  });

  applyTextSize();

  // Sin datos no hay nada que enseñar, y la primera vez que se abre esto es en
  // el sofá, no en el aeropuerto: se siembra el viaje de prueba.
  state.plans = await allPlans(db);
  plansStale = false;
  if (state.plans.length === 0) await seed();

  spike.startedAt = localStorage.getItem(SPIKE_KEY);
  spike.info = await probeInfo().catch(() => spike.info);

  // El scroll al volver atrás lo repone la app, no el navegador: así no se pisan.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('hashchange', () => void navigate());
  addEventListener('scroll', onScroll, { passive: true });
  // `toggle` no burbujea: se escucha en captura.
  document.addEventListener('toggle', onToggle, true);
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('input', onInput);
  document.addEventListener('pointerdown', onGripDown);
  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: true });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', () => {
    touching = false;
    endPull();
  }, { passive: true });
  initFloating();

  await navigate();

  // El «ahora» sale del reloj, y el reloj avanza sin que nadie toque nada:
  // se repinta cada medio minuto y al volver a la app desde otra o desde el
  // bolsillo, que es cuando iOS la reanuda tal como estaba hace una hora.
  setInterval(tick, 30_000);
  document.addEventListener('visibilitychange', tick);
  addEventListener('pageshow', tick);

  // Después de `navigate`, que es quien llena `state.plans`: la decisión de
  // §12.2 depende de si hoy cae dentro de un viaje.
  void registerWorker();
}

/**
 * §12.2 — «nunca actualizar sin avisar durante un viaje activo».
 *
 * El worker nuevo se queda esperando por defecto. Se le deja pasar sólo si hoy
 * no cae dentro de ningún viaje: recargar la app a media jornada, sin red para
 * arreglar nada si la versión nueva falla, es el peor momento imaginable. Si
 * hay viaje en curso, espera a que termine o a que se pulse en Ajustes.
 */
async function registerWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;

  // En desarrollo el service worker estorba: hace bien su trabajo —servir lo
  // cacheado y no actualizar durante un viaje— y eso significa que ningún
  // cambio se ve hasta aceptarlo a mano. En localhost sólo se registra si se
  // pide con `?sw=1`, que es como se prueba el propio §12.2.
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (local && !new URLSearchParams(location.search).has('sw')) return;

  try {
    const registration = await navigator.serviceWorker.register('./sw.js');

    const consider = (worker: ServiceWorker | null) => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          void maybeActivate(registration);
        }
      });
    };

    consider(registration.installing);
    if (registration.waiting) void maybeActivate(registration);
    registration.addEventListener('updatefound', () => consider(registration.installing));
  } catch {
    /* sin service worker la app sigue funcionando, sólo que sin caché */
  }
}

let waiting: ServiceWorkerRegistration | null = null;

async function maybeActivate(registration: ServiceWorkerRegistration): Promise<void> {
  // La fecha de verdad, no la del reloj simulado: lo que se protege es el viaje
  // real, y un reloj puesto para probar no debe dejar la app sin actualizar.
  const todayIso = today({ date: null, time: null });
  const travelling = state.plans.some((p) => todayIso >= p.plan.startDate && todayIso <= p.plan.endDate);

  if (travelling) {
    // Se avisa y se espera. La decisión es del usuario, no del reloj: en
    // Ajustes hay un botón para aceptarla si hace falta ya.
    waiting = registration;
    state.updateReady = true;
    state.flash = 'A new version is available. It does not install itself during the trip: go to Settings.';
    render();
    return;
  }

  activateWaiting(registration);
}

function activateWaiting(registration: ServiceWorkerRegistration): void {
  registration.waiting?.postMessage('SKIP_WAITING');
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
}

async function seed(): Promise<void> {
  const response = await fetch('./data/sevilla-test.trip.json');
  const file: TripFile = await response.json();
  await savePlan(db, file.tripId, file.payload, file.version);
  plansStale = true;
  if (!(await loadJournal(db, file.tripId))) {
    await saveJournal(db, emptyJournal(file.tripId));
  }
}

/* ── Navegación y render ─────────────────────────────────────────────── */

let shownHash: string | null = null;

/**
 * El scroll de cada pantalla, por su hash, guardado al salir de ella. Al
 * volver atrás se recupera, para que «atrás» deje la pantalla exactamente
 * como estaba. Un enlace hacia delante borra el valor guardado de su destino:
 * una pantalla nueva empieza arriba.
 */
const scrollByHash = new Map<string, number>();

/**
 * Las pantallas vistas, en orden, tal como las tiene el historial. Sirve para
 * que el botón de volver use «atrás» de verdad cuando hay pantalla anterior (y
 * se recupere su posición sin apilar historial) y siga su enlace cuando no la
 * hay, por ejemplo con la app abierta directamente en una parada.
 */
const trail: string[] = [];
/** La próxima navegación sustituye la pantalla actual en vez de apilarla. */
let replacing = false;

/**
 * Los viajes guardados se leen de IndexedDB una vez y se quedan en memoria;
 * sólo se vuelven a leer cuando se guarda algo. Antes se leían en cada toque:
 * con un viaje de 18 MB eso es mucha memoria removida para nada, y además cada
 * pantalla dependía de que la base de datos respondiera en ese momento.
 */
let plansStale = true;

/**
 * Cambiar de pantalla no debe poder dejar la app muerta. Si la base de datos
 * falla (iOS a veces corta la conexión tras mucho rato en segundo plano), se
 * reabre y se reintenta una vez; si aun así falla, se dice.
 */
async function navigate(): Promise<void> {
  try {
    await show();
  } catch {
    try {
      db.close();
      db = await openDb();
      plansStale = true;
      await show();
    } catch (error) {
      fatal(error);
    }
  }
}

async function show(): Promise<void> {
  const changed = location.hash !== shownHash;
  if (changed) {
    if (shownHash !== null) {
      scrollByHash.set(shownHash, window.scrollY);
      // El aviso («Loaded…») es de la pantalla en la que salió: no viaja a la siguiente.
      state.flash = null;
    }
    if (trail.length >= 2 && trail[trail.length - 2] === location.hash) trail.pop();
    else if (replacing && trail.length) trail[trail.length - 1] = location.hash;
    else trail.push(location.hash);
  }
  replacing = false;
  shownHash = location.hash;
  state.route = parseRoute(location.hash);
  if (changed) state.mapOpen = false;
  if (plansStale) {
    state.plans = await allPlans(db);
    plansStale = false;
  }
  // Sólo las pantallas que lo enseñan: fuera de ellas no hace falta preguntar.
  if (state.route.name === 'settings' || state.route.name === 'library') {
    state.storage = await storageStatus();
  }

  const tripId = 'tripId' in state.route ? state.route.tripId : null;
  state.plan = tripId ? (state.plans.find((p) => p.tripId === tripId)?.plan ?? null) : null;
  // El registro no lo usa ninguna pantalla (la app es una guía, no un diario).
  state.journal = null;
  // Lo marcado en las listas: un registro pequeño, se lee al entrar en el viaje.
  if (tripId && state.checks?.tripId !== tripId) state.checks = await loadChecks(db, tripId);
  if (tripId && state.expenses?.tripId !== tripId) state.expenses = await loadExpenses(db, tripId);
  if (tripId && state.notes?.tripId !== tripId) state.notes = await loadNotes(db, tripId);
  // El cambio de moneda vive en el teléfono, no en el archivo del viaje.
  state.rate = state.plan ? readRate(localStorage.getItem(rateKey(state.plan.currency))) : null;

  render();
  // `render` conserva el scroll para los repintados. Al cambiar de pantalla
  // se vuelve a donde se estaba si es una vuelta atrás, y si no, arriba.
  if (changed) {
    const top = scrollByHash.get(location.hash) ?? 0;
    window.scrollTo({ top });
    const got = window.scrollY;
    if (got !== top) {
      // La página aún no tenía toda su altura (fotos sin decodificar): se
      // vuelve a intentar en el siguiente pintado, si nadie ha movido el scroll.
      requestAnimationFrame(() => {
        if (window.scrollY === got) window.scrollTo({ top });
      });
    }
    onScroll();
  }
  if (goToNow) {
    goToNow = false;
    scrollToNow(false);
  }
  // Con la pantalla ya pintada y en su sitio: pedirlo antes la pintaría con el
  // scroll de la pantalla de la que se viene.
  if (state.route.name === 'money' && navigator.onLine && rateIsStale(state.rate, today(state.clock))) {
    void updateRate(false);
  }
}

/** Marca el documento cuando se ha bajado: los controles de arriba flotan y el título se aparta. */
function onScroll(): void {
  document.documentElement.classList.toggle('scrolled', window.scrollY > 28);
  updateNowButton();
}

/** Un enlace hacia delante: su destino empieza arriba aunque se haya visitado antes. */
function forward(hash: string): void {
  scrollByHash.delete(hash);
  // Y con todo plegado: lo que se abrió la última vez no se recuerda.
  for (const key of [...openDetails.keys()]) if (key.startsWith(`${hash}#`)) openDetails.delete(key);
}

/** Lo último pintado, para que el repintado del reloj no toque nada si nada cambió. */
let lastHtml = '';
/** Hay un dedo en la pantalla: repintar ahora se comería el toque o el gesto. */
let touching = false;

/** El repintado periódico. Ajustes y las listas quedan fuera: tienen campos que perderían el foco. */
function tick(): void {
  if (document.visibilityState !== 'visible' || state.route.name === 'settings' || state.route.name === 'list' || state.route.name === 'money') return;
  if (touching) {
    setTimeout(tick, 1500);
    return;
  }
  render(true);
}

/**
 * El reloj simulado es para probar antes del viaje. Si se queda puesto, «hoy»
 * y «ahora» son mentira sin que nada lo diga: mientras esté activo se avisa en
 * todas las pantallas, con un toque para ir a quitarlo.
 */
function clockBanner(): string {
  const { date, time } = state.clock;
  if (!date && !time) return '';
  if (state.route.name === 'settings') return '';
  const what = [date, time].filter(Boolean).join(' ');
  return `<a class="simclock" href="#/settings">Simulated clock: ${escapeText(what)} · not the real time · tap to change</a>`;
}

function render(onlyIfChanged = false): void {
  const root = document.getElementById('app')!;
  const scroll = window.scrollY;

  const screen =
    state.route.name === 'settings'
      ? settingsScreen(state, spike)
      : state.route.name === 'day'
        ? dayScreen(state)
        : state.route.name === 'stop'
          ? stopScreen(state)
          : state.route.name === 'place'
            ? placeScreen(state)
            : state.route.name === 'bookings'
              ? bookingsScreen(state)
              : state.route.name === 'pass'
                ? passScreen(state)
              : state.route.name === 'passport'
                ? passportScreen(state)
              : state.route.name === 'lists'
                ? listsScreen(state)
                : state.route.name === 'list'
                  ? listScreen(state)
                : state.route.name === 'money'
                  ? moneyScreen(state)
              : state.route.name === 'hotel'
                ? hotelScreen(state)
                : state.route.name === 'trip'
                  ? tripScreen(state)
                  : libraryScreen(state);

  const html =
    (state.flash ? `<div class="install">${escapeText(state.flash)}</div>` : '') + screen + clockBanner();
  if (onlyIfChanged && html === lastHtml) return;
  lastHtml = html;
  // Un repintado con el conversor en uso (llega el cambio de internet) no debe
  // dejar al usuario sin el campo en el que estaba escribiendo.
  const typing = (document.activeElement as HTMLElement | null)?.dataset?.money;
  root.innerHTML = html;
  if (typing) {
    const input = root.querySelector<HTMLInputElement>(`[data-money="${typing}"]`);
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  }
  root.querySelectorAll('details').forEach((d, i) => {
    const open = openDetails.get(detailsKey(i));
    if (open !== undefined) d.open = open;
  });
  window.scrollTo({ top: scroll });
  markFits(root);
  updateNowButton();
}

/** Los párrafos con «Read more» que caben en tres líneas no necesitan el botón. */
function markFits(root: HTMLElement): void {
  root.querySelectorAll<HTMLDetailsElement>('details.clamp:not([open])').forEach((d) => {
    const p = d.querySelector('p');
    if (p && p.scrollHeight <= p.clientHeight + 2) d.classList.add('fits');
  });
}

/**
 * Los desplegables (las estancias del viaje, «Good to know») que el usuario ha
 * abierto o cerrado, por pantalla y posición. Un repintado o la vuelta atrás
 * los deja como estaban; si no, la pantalla no cabría igual y el scroll no
 * volvería al mismo sitio.
 */
const openDetails = new Map<string, boolean>();

function detailsKey(i: number): string {
  return `${location.hash}#${i}`;
}

function onToggle(event: Event): void {
  const d = event.target;
  if (!(d instanceof HTMLDetailsElement)) return;
  if (d.classList.contains('fits') && d.open) {
    d.open = false;
    return;
  }
  const all = Array.from(document.querySelectorAll('#app details'));
  openDetails.set(detailsKey(all.indexOf(d)), d.open);
}

/* ── Eventos ─────────────────────────────────────────────────────────── */

function onClick(event: Event): void {
  // Los enlaces normales de la app (href="#/...") navegan solos; sólo se
  // anota que van hacia delante.
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#/"]');
  if (link && !link.dataset.go && !link.dataset.swap) {
    state.flash = null;
    if (link.classList.contains('back')) {
      // Volver: «atrás» de verdad si hay pantalla anterior, que recupera su
      // posición y no apila historial. Sin ella, el enlace a la pantalla madre.
      if (trail.length >= 2) {
        event.preventDefault();
        history.back();
      }
      return;
    }
    forward(link.getAttribute('href')!);
    return;
  }
  const target = (event.target as HTMLElement).closest<HTMLElement>('[data-act],[data-go],[data-swap]');
  if (!target) return;
  // Los campos se atienden en `change`. Cancelar su clic impediría que se
  // abriera el selector de archivos, o el de fecha.
  if (target instanceof HTMLInputElement) return;

  // Pasar al día o a la parada de al lado no apila historial: sustituye.
  if (target.dataset.swap) {
    event.preventDefault();
    swap(target.dataset.swap);
    return;
  }

  const go = target.dataset.go;
  if (go) {
    event.preventDefault();
    state.flash = null;
    forward(go);
    location.hash = go;
    return;
  }

  event.preventDefault();
  void act(target.dataset.act!, target);
}

/* ── Deslizar ────────────────────────────────────────────────────────── */

/** Ancho mínimo del gesto, y margen del borde que se deja al «atrás» de iOS. */
const SWIPE_MIN = 60;
const EDGE = 24;

let touchStart: { x: number; y: number } | null = null;

function onTouchStart(event: TouchEvent): void {
  touching = true;
  const t = event.touches[0];
  const fromEdge = t.clientX < EDGE || t.clientX > innerWidth - EDGE;
  touchStart = event.touches.length === 1 && !fromEdge ? { x: t.clientX, y: t.clientY } : null;
  startPull(event);
}

function onTouchMove(event: TouchEvent): void {
  if (pull) movePull(event.touches[0].clientY);
}

function onTouchEnd(event: TouchEvent): void {
  touching = event.touches.length > 0;
  if (pull && finishPull()) {
    touchStart = null;
    return;
  }
  const from = touchStart;
  touchStart = null;
  if (!from || !state.plan) return;

  const t = event.changedTouches[0];
  const dx = t.clientX - from.x;
  const dy = t.clientY - from.y;
  // Horizontal de verdad: largo y bastante más ancho que alto, para no
  // robarle el gesto al scroll.
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < 2 * Math.abs(dy)) return;

  const { prev, next } = neighbours(state.plan, state.route);
  const target = dx < 0 ? next : prev;
  if (target) swap(routeHash(target));
}

function swap(hash: string): void {
  if (hash === location.hash) return;
  state.flash = null;
  forward(hash);
  replacing = true;
  location.replace(hash);
}

function onChange(event: Event): void {
  const target = event.target as HTMLInputElement;
  const action = target.dataset.act;
  if (action === 'set-date') setClock({ ...state.clock, date: target.value || null });
  if (action === 'set-time') setClock({ ...state.clock, time: target.value || null });
  if (action === 'load-file' && target.files?.[0]) void loadFile(target.files[0]);
  if (action === 'load-audio' && target.files?.length) void loadAudioFiles(Array.from(target.files));
}

/**
 * La audioguía: los archivos elegidos se guardan uno a uno en IndexedDB con
 * su nombre como clave, que es lo que el viaje cita. Uno a uno y no en una
 * sola transacción: son cientos de megas, y así un fallo a mitad deja
 * guardados los que ya entraron.
 */
async function loadAudioFiles(files: File[]): Promise<void> {
  let saved = 0;
  let failed = '';
  for (const file of files) {
    state.flash = `Saving audio… ${saved + 1} of ${files.length}`;
    render();
    try {
      await saveAudio(db, file.name, file);
      state.audioFiles.add(file.name);
      saved++;
    } catch {
      failed = file.name;
      break;
    }
  }
  await requestPersistence().catch(() => false);
  state.storage = await storageStatus();
  const known = new Set(state.plans.flatMap((p) => (p.plan.audio ?? []).map((t) => t.file)));
  const unknown = known.size ? files.filter((f) => !known.has(f.name)).length : 0;
  state.flash = failed
    ? `Saved ${saved} of ${files.length} audio files, then ${failed} failed (storage full?). Try the rest again.`
    : `Saved ${saved} audio file${saved === 1 ? '' : 's'}.${unknown ? ` ${unknown} of them are not named in the trip, so nothing will play them.` : ''}`;
  render();
}

/**
 * §9.2 — carga de un archivo elegido por el usuario. Se valida entero antes de
 * tocar nada: un plan malo no debe sustituir a uno bueno. De momento sólo
 * `kind: "trip"`; los parches necesitan la pantalla de diff (§9.3).
 */
async function loadFile(picked: File): Promise<void> {
  let file: TripFile;
  try {
    file = JSON.parse(await picked.text());
  } catch {
    state.flash = `${picked.name}: not a valid trip file.`;
    render();
    return;
  }

  if (file?.kind !== 'trip') {
    state.flash = `${picked.name}: only complete trip files can be loaded for now.`;
    render();
    return;
  }

  const stored = state.plans.find((p) => p.tripId === file.tripId);
  const result = validateFile(file, { appliedVersion: stored?.version });

  if (!result.applicable) {
    // Sólo los motivos: el informe completo de avisos no cabe en un teléfono.
    state.flash = `${picked.name}: not loaded. ${result.blockers.join(' ')}`;
    render();
    return;
  }

  try {
    await savePlan(db, file.tripId, file.payload, file.version);
  } catch {
    // La escritura es todo o nada: si falla, el viaje que había sigue intacto.
    state.flash = `${picked.name}: could not be saved (storage full or not available). The trip that was loaded before is still there.`;
    render();
    return;
  }
  plansStale = true;
  // Con el viaje dentro, se pide al navegador que no lo borre por su cuenta.
  // Antes sólo se pedía desde un botón de Ajustes que nadie tiene por qué pulsar.
  await requestPersistence().catch(() => false);

  await navigate();
  state.flash = `Loaded: ${picked.name}, version ${file.version}. ${result.warnings} warnings.`;
  render();
}

async function act(action: string, el: HTMLElement): Promise<void> {
  switch (action) {
    case 'toggle-past':
      state.showPast = !state.showPast;
      localStorage.setItem(SHOW_PAST_KEY, state.showPast ? '1' : '0');
      render();
      return;
    case 'now': {
      const target = nowHash();
      if (!target) return;
      if (target === location.hash) scrollToNow(true);
      else {
        state.flash = null;
        forward(target);
        goToNow = true;
        location.hash = target;
      }
      return;
    }
    case 'nearby':
      state.nearby = (el.dataset.filter as NearbyFilter) ?? 'all';
      render();
      break;

    case 'nearby-sort': {
      if (el.dataset.sort !== 'me') {
        state.nearbySort = 'hotel';
        render();
        break;
      }
      // Una lectura por toque, no un seguimiento continuo (§8.3): volver a
      // tocar «From where I am» la refresca.
      const position = await currentPosition();
      if (position) {
        state.position = position;
        state.nearbySort = 'me';
        state.flash = null;
      } else {
        state.flash = 'Location not available. Check that the app is allowed to use it.';
      }
      render();
      break;
    }

    case 'play': {
      const track = state.plan?.audio?.find((t) => t.file === el.dataset.file);
      if (track) await playTrack(track);
      break;
    }

    case 'audio-clear':
      if (!confirm('Remove all the audio files from this phone? The trip itself stays.')) break;
      await clearAudio(db);
      state.audioFiles = new Set();
      state.storage = await storageStatus();
      state.flash = 'Audio removed.';
      render();
      break;

    /* Conversor de moneda */
    case 'rate-update':
      await updateRate(true);
      break;

    case 'spend-open':
      openSpend(null);
      break;

    case 'spend-edit':
      openSpend(el.dataset.id ?? null);
      break;

    case 'spend-cancel':
      spendDialog()?.close();
      break;

    case 'spend-remove': {
      const item = state.expenses?.items.find((x) => x.id === spendDialog()?.dataset.id);
      if (!item || !state.expenses || !state.plan) break;
      const what = item.what || 'this expense';
      if (!confirm(`Delete ${what} (${formatMoney(item.local, state.plan.currency, state.rate ?? undefined)})?`)) break;
      spendDialog()?.close();
      await changeExpenses(removeExpense(state.expenses, item.id));
      break;
    }

    case 'spend-hide':
      state.hideSpent = !state.hideSpent;
      localStorage.setItem(HIDE_SPENT_KEY, state.hideSpent ? '1' : '0');
      render();
      break;

    /* Diario */
    case 'note-open':
      openNote(null, el.dataset.day ?? '');
      break;

    case 'note-edit':
      openNote(el.dataset.id ?? null, '');
      break;

    case 'note-cancel': {
      // Un toque en falso no debe tirar un párrafo dictado.
      const d = noteDialog();
      const written = d?.querySelector('textarea')?.value.trim() ?? '';
      const before = state.notes?.items.find((n) => n.id === d?.dataset.id)?.text ?? '';
      if (written && written !== before && !confirm('Discard what you wrote?')) break;
      closeNote(true);
      break;
    }

    case 'note-delete': {
      const id = noteDialog()?.dataset.id;
      if (!id || !state.notes) break;
      if (!confirm('Delete this note? It cannot be undone.')) break;
      closeNote(true);
      await changeNotes(removeNote(state.notes, id));
      break;
    }

    case 'notes-backup':
      // Sin `await` antes: iOS sólo abre el menú de compartir dentro del toque.
      backupNotes();
      break;

    case 'top':
      window.scrollTo({ top: 0, behavior: 'smooth' });
      break;

    /* Listas para marcar */
    case 'tick': {
      if (!state.checks || !el.dataset.key) break;
      const li = el.closest('li');
      // Con lo hecho escondido, lo que se marca se desvanece antes de irse,
      // para que se vea qué se ha marcado.
      if (state.checks.hideDone && li && !state.checks.ticks[el.dataset.key]) {
        if (li.classList.contains('leaving')) break;
        li.classList.add('done');
        el.setAttribute('aria-pressed', 'true');
        el.querySelector('.box')!.innerHTML = ICONS.tick;
        requestAnimationFrame(() => li.classList.add('leaving'));
        await new Promise((r) => setTimeout(r, 350));
      }
      await changeChecks(toggle(state.checks, el.dataset.key));
      break;
    }

    case 'hide-done':
      if (state.checks) await changeChecks(setHideDone(state.checks, !state.checks.hideDone));
      break;

    case 'remove-item': {
      const { list, item } = el.dataset;
      if (!state.checks || !list || !item) break;
      if (!confirm('Remove this item from the list?')) break;
      await changeChecks(removeItem(state.checks, list, item));
      break;
    }

    case 'clear-ticks': {
      const { list, scope } = el.dataset;
      if (!state.checks || !list || !scope) break;
      if (!confirm('Untick everything on this list?')) break;
      await changeChecks(clearTicks(state.checks, list, scope));
      break;
    }

    /* Mapa del día */
    case 'map-open':
      state.mapOpen = true;
      render();
      break;

    case 'map-close':
      state.mapOpen = false;
      render();
      break;

    case 'locate': {
      // Una lectura por toque (§8.3). El punto se queda donde se leyó.
      const position = await currentPosition();
      state.position = position;
      state.flash = position ? null : 'Location not available. Check that the app is allowed to use it.';
      render();
      break;
    }

    /* Ajustes */
    case 'persist':
      await requestPersistence();
      await navigate();
      break;

    case 'text-size':
      state.textSize = Number(el.dataset.size) || 100;
      localStorage.setItem(TEXT_SIZE_KEY, String(state.textSize));
      applyTextSize();
      render();
      break;

    case 'clock-reset':
      setClock({ date: null, time: null });
      break;

    case 'update-now':
      if (waiting) activateWaiting(waiting);
      break;

    case 'seed':
      await seed();
      await navigate();
      break;

    /* Spike (§8.4) */
    case 'spike-write':
      spike.busy = 'Writing…';
      render();
      {
        const result = await writeProbe(150, (p) => {
          spike.busy = `Writing… ${Math.round((p.written / p.total) * 100)} %`;
          const node = document.querySelector('.panel .meta:last-of-type');
          if (node) node.textContent = spike.busy;
        });
        await requestPersistence();
        if (result.ok) localStorage.setItem(SPIKE_KEY, new Date().toISOString());
        spike.startedAt = localStorage.getItem(SPIKE_KEY);
        spike.info = await probeInfo();
        spike.busy = result.ok ? null : `Failed: ${result.error}`;
      }
      await navigate();
      break;

    case 'spike-verify':
      spike.busy = 'Reading…';
      render();
      spike.ranges = await verifyRanges();
      spike.info = await probeInfo();
      spike.busy = null;
      await navigate();
      break;

    case 'spike-delete':
      await deleteProbe();
      localStorage.removeItem(SPIKE_KEY);
      spike = { info: await probeInfo(), ranges: null, startedAt: null, busy: null };
      await navigate();
      break;
  }
}

/**
 * Añadir a una lista: el formulario de cada sección. Después se vuelve a poner
 * el cursor en el mismo campo, para poder añadir varias cosas seguidas.
 */
function onSubmit(event: Event): void {
  const form = event.target as HTMLFormElement;
  if (form.dataset.form === 'expense') {
    event.preventDefault();
    saveSpend(form);
    return;
  }
  if (form.dataset.form === 'note') {
    event.preventDefault();
    saveNote(form.querySelector('textarea')?.value ?? '');
    return;
  }
  if (form.dataset.form === 'rate') {
    event.preventDefault();
    setManualRate(form.querySelector('input')?.value ?? '');
    return;
  }
  if (form.dataset.form !== 'add') return;
  event.preventDefault();
  const input = form.querySelector('input');
  const { list, section } = form.dataset;
  if (!state.checks || !input || !list) return;
  const next = addItem(state.checks, list, Number(section) || 0, input.value, `u${Date.now().toString(36)}`);
  if (next === state.checks) return;
  // El foco se pone en el mismo toque, antes de guardar: iOS sólo deja el
  // teclado abierto si el campo se enfoca dentro del gesto del usuario.
  void changeChecks(next, () =>
    document.querySelector<HTMLInputElement>(`form[data-list="${CSS.escape(list)}"][data-section="${section}"] input`)?.focus(),
  );
}

/* ── Conversor de moneda ──────────────────────────────────────────────── */

/**
 * Al escribir en un campo del conversor se rellena el otro, sin repintar: un
 * repintado cerraría el teclado a cada cifra. Lo escrito queda en el estado
 * por si algo repinta después.
 */
function onInput(event: Event): void {
  const input = event.target as HTMLInputElement;
  if (input.dataset.note !== undefined) {
    keepDraft(input.value);
    return;
  }
  const side = input.dataset.money;
  if ((side !== 'local' && side !== 'home') || !state.plan) return;
  state.money = { amount: input.value, side };
  const rate = state.rate;
  const n = parseAmount(input.value);
  const other = document.querySelector<HTMLInputElement>(`[data-money="${side === 'local' ? 'home' : 'local'}"]`);
  if (!other) return;
  other.value =
    rate && n !== null
      ? side === 'local'
        ? plainAmount(toHome(n, rate), HOME_CURRENCY, rate)
        : plainAmount(toLocal(n, rate), state.plan.currency, rate)
      : '';
  const add = document.querySelector<HTMLButtonElement>('[data-act="spend-open"]');
  if (add) add.disabled = !(rate && n !== null && n > 0);
}

/** Lo que hay en el conversor, en las dos monedas. `null` si no hay cantidad. */
function converted(): { local: number; home: number } | null {
  const rate = state.rate;
  const n = parseAmount(state.money.amount);
  if (!rate || n === null || !(n > 0)) return null;
  return state.money.side === 'local' ? { local: n, home: toHome(n, rate) } : { local: toLocal(n, rate), home: n };
}

/**
 * El diálogo de un gasto. Vive fuera de `#app`: el cambio que llega de internet
 * repinta la pantalla, y lo cerraría a medio escribir.
 *
 * Nuevo: la cantidad sale del conversor y se pide el concepto y el día (hoy,
 * salvo que se cambie). Ya apuntado: se puede cambiar también la cantidad, y
 * borrarlo.
 */
function spendEl(): HTMLDialogElement {
  const el = document.createElement('dialog');
  el.id = 'spend';
  el.className = 'spend';
  el.innerHTML = `<form data-form="expense">
      <p class="eyebrow" data-spend-title></p>
      <p class="amt" data-spend-amount></p>
      <label class="fld amtfld"><span>Amount</span><span class="in"><input name="local" inputmode="decimal" autocomplete="off" enterkeyhint="done"><span class="code" data-spend-code></span></span></label>
      <label class="fld"><span>What was it?</span><input name="what" placeholder="Taxi, dinner…" autocomplete="off" enterkeyhint="done"></label>
      <label class="fld"><span>Day</span><input name="date" type="date" required></label>
      <div class="btns"><button type="button" class="btn ghost del" data-act="spend-remove">Delete</button><span class="grow"></span><button type="button" class="btn ghost" data-act="spend-cancel">Cancel</button><button class="btn" type="submit">Save</button></div>
    </form>`;
  return el;
}

const spendDialog = () => document.querySelector<HTMLDialogElement>('#spend');

/** Abre el diálogo: `id` es el gasto que se cambia, o `null` para uno nuevo con lo del conversor. El foco, dentro del toque. */
function openSpend(id: string | null): void {
  const dialog = spendDialog();
  const plan = state.plan;
  if (!dialog || !plan || !state.expenses) return;
  const item = id ? state.expenses.items.find((x) => x.id === id) : undefined;
  const amount = item ? null : converted();
  if (!item && !amount) return;

  dialog.dataset.id = item?.id ?? '';
  const field = (name: string) => dialog.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
  dialog.querySelector('[data-spend-title]')!.textContent = item ? 'Change expense' : 'Add expense';
  dialog.querySelector<HTMLElement>('[data-spend-code]')!.textContent = plan.currency;
  // Nuevo: la cantidad se enseña grande y no se toca aquí. Al cambiar uno: es un campo.
  const shown = dialog.querySelector<HTMLElement>('[data-spend-amount]')!;
  shown.hidden = !amount;
  if (amount) {
    shown.innerHTML = `${escapeText(formatMoney(amount.local, plan.currency, state.rate ?? undefined))} <small>${escapeText(
      formatMoney(amount.home, HOME_CURRENCY),
    )}</small>`;
  }
  dialog.querySelector<HTMLElement>('.amtfld')!.hidden = !item;
  dialog.querySelector<HTMLElement>('.del')!.hidden = !item;
  field('local').value = item ? String(Number(item.local.toFixed(2))) : '';
  field('what').value = item?.what ?? '';
  field('date').value = item?.date ?? today(state.clock);
  dialog.showModal();
  (item ? field('local') : field('what')).focus();
}

/** Guarda el gasto, nuevo o cambiado. Uno nuevo deja el conversor vacío para el siguiente. */
function saveSpend(form: HTMLFormElement): void {
  const dialog = spendDialog();
  const data = new FormData(form);
  const what = String(data.get('what') ?? '');
  const date = String(data.get('date') ?? '') || today(state.clock);
  const id = dialog?.dataset.id;
  if (!state.expenses) return;

  if (id) {
    const local = parseAmount(String(data.get('local') ?? ''));
    if (local === null || !(local > 0)) {
      alert('Type an amount above zero.');
      return;
    }
    dialog?.close();
    (document.activeElement as HTMLElement | null)?.blur();
    void changeExpenses(updateExpense(state.expenses, id, { what, date, local }));
    return;
  }

  const amount = converted();
  dialog?.close();
  if (!amount) return;
  const next = addExpense(state.expenses, {
    id: `x${Date.now().toString(36)}`,
    date,
    time: formatClock(nowMinutes(state.clock)),
    what,
    ...amount,
  });
  state.money = { amount: '', side: state.money.side };
  (document.activeElement as HTMLElement | null)?.blur();
  void changeExpenses(next);
}

async function changeExpenses(next: ExpenseState): Promise<void> {
  state.expenses = next;
  render();
  try {
    await saveExpenses(db, next);
  } catch {
    state.flash = 'Could not save the expense on this phone. Try again.';
    render();
  }
}

function saveRate(rate: Rate): void {
  if (!state.plan) return;
  localStorage.setItem(rateKey(state.plan.currency), JSON.stringify(rate));
  state.rate = rate;
}

/**
 * Pide el cambio del día. `loud`: lo ha pedido el usuario con el botón, así
 * que se dice si falla; la petición automática al abrir la pantalla calla.
 */
async function updateRate(loud: boolean): Promise<void> {
  const plan = state.plan;
  if (!plan || state.rateLoading) return;
  state.rateLoading = true;
  render();
  let got: Rate | null = null;
  try {
    const response = await fetch(ecbUrl(plan.currency), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    got = response.ok ? rateFromEcb(await response.json(), plan.currency) : null;
  } catch {
    got = null;
  }
  state.rateLoading = false;
  if (got) {
    saveRate(got);
    if (loud) state.flash = null;
  } else if (loud) {
    state.flash = state.rate
      ? 'Could not update the rate (no connection?). Still using the one shown.'
      : 'Could not get the rate (no connection?). You can type it under "Use a different rate".';
  }
  if (state.route.name === 'money') render();
}

/** El cambio escrito a mano: el de la casa de cambio. Vale hasta que se pida el oficial. */
function setManualRate(text: string): void {
  const perHome = parseAmount(text);
  if (perHome === null || !(perHome > 0)) {
    state.flash = 'Type how many units you get for 1 euro, for example 35.5.';
    render();
    return;
  }
  saveRate({ perHome, date: today(state.clock), source: 'manual' });
  state.flash = null;
  (document.activeElement as HTMLElement | null)?.blur();
  render();
}

/**
 * Ordenar a mano: se arrastra desde el asa de la derecha. La fila sigue al
 * dedo y, al pasar la mitad de la vecina, cambia de sitio con ella en la
 * página; al soltar se guarda el orden. Sólo dentro de su sección. El asa
 * tiene `touch-action: none`, así que arrastrar no mueve la página, y el resto
 * de la fila sigue sirviendo para desplazarse.
 */
function onGripDown(event: PointerEvent): void {
  const grip = (event.target as Element).closest<HTMLElement>('[data-grip]');
  const li = grip?.closest('li');
  const ul = li?.parentElement;
  if (!grip || !li || !ul || !state.checks || !state.plan || event.button > 0) return;
  event.preventDefault();
  // Se escucha en toda la ventana y no con captura sobre el asa: al mover la
  // fila en la página el navegador suelta la captura y se perdería el gesto.
  const pointer = event.pointerId;

  const grabDy = event.clientY - li.getBoundingClientRect().top;
  let y = event.clientY;
  let frame = 0;
  li.classList.add('lifted');
  ul.classList.add('sorting');

  const place = () => {
    li.style.transform = '';
    const top = y - grabDy;
    for (;;) {
      const prev = li.previousElementSibling as HTMLElement | null;
      const next = li.nextElementSibling as HTMLElement | null;
      const h = li.getBoundingClientRect().height;
      if (prev) {
        const r = prev.getBoundingClientRect();
        if (top < r.top + r.height / 2) { ul.insertBefore(li, prev); continue; }
      }
      if (next) {
        const r = next.getBoundingClientRect();
        if (top + h > r.top + r.height / 2) { ul.insertBefore(li, next.nextElementSibling); continue; }
      }
      break;
    }
    li.style.transform = `translateY(${top - li.getBoundingClientRect().top}px)`;
  };
  // Cerca del borde de la pantalla la página se desplaza sola, para poder
  // llevar una fila más allá de lo que se ve.
  const scroll = () => {
    const edge = 70;
    const step = y < edge ? -(edge - y) / 6 : y > innerHeight - edge ? (y - (innerHeight - edge)) / 6 : 0;
    if (step) { window.scrollBy(0, step); place(); }
    frame = requestAnimationFrame(scroll);
  };
  frame = requestAnimationFrame(scroll);

  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    y = e.clientY;
    place();
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    cancelAnimationFrame(frame);
    // Donde se suelta manda, aunque el último movimiento no haya llegado.
    if (e.type === 'pointerup') { y = e.clientY; place(); }
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    li.classList.remove('lifted');
    li.style.transform = '';
    ul.classList.remove('sorting');
    const list = state.plan?.checklists?.find((l) => l.id === ul.dataset.list);
    const id = li.dataset.item;
    if (!state.checks || !list || !id) return render();
    const before = (li.nextElementSibling as HTMLElement | null)?.dataset.item ?? null;
    const next = moveItem(state.checks, list, Number(ul.dataset.section) || 0, id, before);
    if (next === state.checks) return render();
    void changeChecks(next);
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}

/**
 * Se enseña al momento y se guarda después. Si no se puede guardar se dice:
 * una marca que parece puesta y no lo está es peor que ninguna.
 */
async function changeChecks(next: ChecklistState, afterRender?: () => void): Promise<void> {
  state.checks = next;
  render();
  afterRender?.();
  try {
    await saveChecks(db, next);
  } catch {
    state.flash = 'Could not save the list on this phone. Try again.';
    render();
  }
}

const escapeText = (s: string) =>
  s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/**
 * §8.3 — la posición se pide al necesitarla, no con `watchPosition` continuo:
 * ocho horas de chip despierto se comen el móvil, y en un día de ruta el móvil
 * es también el billete y el mapa.
 */
function currentPosition(): Promise<[number, number] | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve([p.coords.latitude, p.coords.longitude]),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30_000 },
    );
  });
}

function loadClock(): SimulatedClock {
  try {
    return JSON.parse(localStorage.getItem(CLOCK_KEY) ?? '') as SimulatedClock;
  } catch {
    return { date: null, time: null };
  }
}

function applyTextSize(): void {
  document.documentElement.style.fontSize = `${state.textSize}%`;
}

function setClock(clock: SimulatedClock): void {
  state.clock = clock;
  localStorage.setItem(CLOCK_KEY, JSON.stringify(clock));
  render();
}

void boot();

/* ── Tirar hacia abajo: el dinero ────────────────────────────────────── */

/**
 * Desde cualquier pantalla del viaje, arriba del todo, seguir tirando hacia
 * abajo abre «Money»; en «Money», el mismo gesto vuelve a donde se estaba. El
 * gesto sólo cuenta si el dedo empieza con la página ya arriba: el impulso de
 * un scroll rápido que llega al tope no abre nada.
 */
const PULL = 90;

let pull: { y: number; dy: number; ready: boolean } | null = null;

function moneyHash(): string | null {
  const plan = state.plan;
  if (!plan || plan.currency === HOME_CURRENCY || !('tripId' in state.route)) return null;
  return routeHash({ name: 'money', tripId: state.route.tripId });
}

function startPull(event: TouchEvent): void {
  pull = null;
  if (event.touches.length !== 1 || window.scrollY > 0 || !moneyHash()) return;
  // Ni con un diálogo abierto, ni al arrastrar un elemento de una lista, ni en un campo.
  if (document.querySelector('dialog[open]')) return;
  const from = event.target as Element | null;
  if (from?.closest?.('.grip, input, textarea, select, #player')) return;
  pull = { y: event.touches[0].clientY, dy: 0, ready: false };
}

function movePull(y: number): void {
  if (!pull) return;
  // Si la página ha bajado, el dedo está haciendo scroll, no tirando.
  if (window.scrollY > 0) {
    endPull();
    return;
  }
  pull.dy = y - pull.y;
  const el = document.getElementById('pull');
  if (!el) return;
  const p = Math.max(0, Math.min(1, pull.dy / PULL));
  el.hidden = p <= 0.1;
  el.style.opacity = String(Math.min(1, p * 2));
  el.style.transform = `translate(-50%, ${Math.round(p * 24)}px) scale(${(0.7 + 0.3 * p).toFixed(3)})`;
  (el.querySelector('.arc') as SVGCircleElement).style.strokeDashoffset = String(Math.round(100 * (1 - p)));
  const back = state.route.name === 'money';
  const ico = el.querySelector('.ico')!;
  const want = back ? 'back' : 'money';
  if (ico.getAttribute('data-k') !== want) {
    ico.setAttribute('data-k', want);
    if (back) ico.innerHTML = ICONS.back;
    else ico.textContent = symbolOf(state.plan?.currency ?? '');
  }
  el.setAttribute('aria-label', back ? 'Release to go back' : 'Release for Money');
  pull.ready = p >= 1;
  el.classList.toggle('ready', p >= 1);
}

function endPull(): void {
  pull = null;
  const el = document.getElementById('pull');
  if (el) el.hidden = true;
}

/** Al soltar: si se tiró lo bastante, abre «Money» o vuelve de ella. */
function finishPull(): boolean {
  const went = !!pull && pull.dy >= PULL && window.scrollY <= 0;
  endPull();
  if (!went) return false;
  if (state.route.name === 'money') {
    if (trail.length >= 2) history.back();
    else location.hash = routeHash({ name: 'trip', tripId: state.route.tripId });
  } else {
    const target = moneyHash()!;
    state.flash = null;
    forward(target);
    location.hash = target;
  }
  return true;
}

/* ── El botón de «ahora» ─────────────────────────────────────────────── */

/** Pedido desde otra pantalla: al llegar al día, bajar hasta la línea de «ahora». */
let goToNow = false;

/** La línea de tiempo de hoy, si hoy es un día del viaje. */
function nowHash(): string | null {
  const plan = state.plan;
  if (!plan || !('tripId' in state.route)) return null;
  const day = plan.days.find((d) => d.date === today(state.clock));
  return day ? routeHash({ name: 'day', tripId: state.route.tripId, dayId: day.id, tab: 'timeline' }) : null;
}

/** El indicador del tirón y el botón de «ahora» viven fuera de `#app`: el repintado no los toca. */
function initFloating(): void {
  const pullEl = document.createElement('div');
  pullEl.id = 'pull';
  pullEl.hidden = true;
  // Un círculo que se va llenando mientras se tira; lleno, al soltar se va.
  pullEl.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="trk" cx="24" cy="24" r="21"/><circle class="arc" cx="24" cy="24" r="21" pathLength="100"/></svg><span class="ico"></span>`;
  const nowEl = document.createElement('button');
  nowEl.id = 'nowbtn';
  nowEl.hidden = true;
  nowEl.dataset.act = 'now';
  nowEl.setAttribute('aria-label', 'Go to now in today’s plan');
  nowEl.className = 'glass';
  nowEl.innerHTML = ICONS.clock;
  document.body.append(pullEl, nowEl, noteEl(), spendEl());
}

/**
 * Se ve en todas las pantallas del viaje mientras hoy sea un día del viaje,
 * menos cuando ya se tiene delante la línea de «ahora».
 */
function updateNowButton(): void {
  const el = document.getElementById('nowbtn');
  if (!el) return;
  const target = nowHash();
  let show = !!target;
  if (show && target === location.hash) {
    const line = document.querySelector('#app .nowline');
    if (line) {
      const r = line.getBoundingClientRect();
      show = r.bottom < 0 || r.top > innerHeight;
    }
  }
  el.hidden = !show;
}

function scrollToNow(smooth: boolean): void {
  const line = document.querySelector('#app .nowline');
  if (!line) return;
  const top = line.getBoundingClientRect().top + window.scrollY - innerHeight * 0.3;
  window.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
}

/* ── El diario ───────────────────────────────────────────────────────── */

/**
 * El diálogo de la nota vive fuera de `#app`, como el botón de «ahora»: el
 * repintado de cada medio minuto lo cerraría con la nota a medio escribir.
 */
function noteEl(): HTMLDialogElement {
  const el = document.createElement('dialog');
  el.id = 'note';
  el.className = 'spend note';
  el.innerHTML = `<form data-form="note">
      <p class="eyebrow" data-note-when></p>
      <textarea data-note rows="7" placeholder="What happened? Tap the microphone on the keyboard to dictate." aria-label="Note"></textarea>
      <div class="btns"><button type="button" class="btn ghost del" data-act="note-delete">Delete</button><span class="grow"></span><button type="button" class="btn ghost" data-act="note-cancel">Cancel</button><button class="btn" type="submit">Save</button></div>
    </form>`;
  return el;
}

const noteDialog = () => document.querySelector<HTMLDialogElement>('#note');

/**
 * Lo escrito se guarda en el teléfono a cada letra hasta que se guarda la nota:
 * si iOS cierra la app con el diálogo abierto (pasa al cambiar de app un rato),
 * al volver a abrir la nota sigue ahí.
 */
const DRAFT_KEY = 'note-draft';
interface Draft {
  tripId: string;
  /** La nota que se estaba cambiando, o `null` si era una nueva. */
  id: string | null;
  dayId: string;
  text: string;
}

function readDraft(): Draft | null {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null;
  } catch {
    return null;
  }
}

function keepDraft(text: string): void {
  const d = noteDialog();
  if (!d || !('tripId' in state.route)) return;
  const draft: Draft = { tripId: state.route.tripId, id: d.dataset.id || null, dayId: d.dataset.day ?? '', text };
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

/** «Sat 19 Dec». */
const shortDay = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');

/** Abre una nota nueva para `dayId`, o la nota `id` para cambiarla. El foco, dentro del toque: iOS sólo abre el teclado así. */
function openNote(id: string | null, dayId: string): void {
  const d = noteDialog();
  const notes = state.notes;
  if (!d || !notes || !('tripId' in state.route)) return;
  const note = id ? notes.items.find((n) => n.id === id) : undefined;
  if (id && !note) return;
  const day = note?.dayId ?? dayId;
  const draft = readDraft();
  const sameDraft = draft && draft.tripId === state.route.tripId && draft.id === (id ?? null) && (id || draft.dayId === day);

  d.dataset.id = id ?? '';
  d.dataset.day = day;
  const when = d.querySelector<HTMLElement>('[data-note-when]')!;
  when.textContent = note
    ? `Note · ${shortDay(note.date)}, ${note.time}${note.stop ? ` · ${note.stop}` : ''}`
    : `New note · ${shortDay(today(state.clock))}, ${formatClock(nowMinutes(state.clock))}`;
  d.querySelector<HTMLElement>('.del')!.hidden = !note;
  const area = d.querySelector('textarea')!;
  area.value = sameDraft ? draft.text : (note?.text ?? '');
  d.showModal();
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
}

function closeNote(dropDraft: boolean): void {
  if (dropDraft) localStorage.removeItem(DRAFT_KEY);
  (document.activeElement as HTMLElement | null)?.blur();
  noteDialog()?.close();
}

/** La parada que toca según el reloj: la última a la que ya se ha llegado. Sólo el día de hoy. */
function stopNow(dayId: string): string | undefined {
  const plan = state.plan;
  const day = plan?.days.find((x) => x.id === dayId);
  if (!plan || !day || day.date !== today(state.clock)) return undefined;
  const now = nowMinutes(state.clock);
  const reached = computeSchedule(day).stops.filter((st) => st.arrive <= now);
  const last = reached[reached.length - 1];
  return last ? plan.places[last.waypoint.place]?.name : undefined;
}

const stampNow = () => `${today(state.clock)} ${formatClock(nowMinutes(state.clock))}`;

function saveNote(text: string): void {
  const d = noteDialog();
  const notes = state.notes;
  if (!d || !notes) return;
  const id = d.dataset.id;
  const dayId = d.dataset.day ?? '';
  closeNote(true);
  if (id) {
    void changeNotes(editNote(notes, id, text, stampNow()));
    return;
  }
  const stop = stopNow(dayId);
  const next = addNote(notes, {
    id: `n${Date.now().toString(36)}`,
    dayId,
    date: today(state.clock),
    time: formatClock(nowMinutes(state.clock)),
    ...(stop ? { stop } : {}),
    text,
  });
  if (next === notes) return;
  state.flash = 'Note saved. It is in Journal, at the end of the plan.';
  void changeNotes(next);
}

async function changeNotes(next: NoteState): Promise<void> {
  state.notes = next;
  render();
  try {
    await saveNotes(db, next);
  } catch {
    state.flash = 'Could not save the note on this phone. Try again.';
    render();
  }
}

/**
 * La copia: todo el diario como un archivo de texto, al menú de compartir de
 * iOS, donde «Guardar en Archivos» lo deja en iCloud Drive. El nombre es
 * siempre el mismo, así que guardarlo otra vez sustituye al anterior. Sin menú
 * de compartir (el Mac), se descarga.
 */
function backupNotes(): void {
  const plan = state.plan;
  const notes = state.notes;
  if (!plan || !notes || !('tripId' in state.route)) return;
  const stamp = stampNow();
  const name = journalFileName(plan, state.route.tripId);
  const file = new File([journalText(plan, state.route.tripId, notes.items, stamp)], name, { type: 'text/plain' });
  const done = () => void changeNotes(markBackedUp(state.notes!, stamp));

  if (navigator.canShare?.({ files: [file] })) {
    navigator.share({ files: [file] }).then(done, (err: unknown) => {
      // Cerrar el menú sin elegir nada no es un error.
      if ((err as { name?: string })?.name === 'AbortError') return;
      state.flash = 'Could not open the share menu. Try again.';
      render();
    });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  done();
}
