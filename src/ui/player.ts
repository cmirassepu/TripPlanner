/**
 * El reproductor de la audioguía.
 *
 * Vive fuera de `#app`: la app repinta la pantalla entera cada medio minuto y
 * en cada cambio de ruta, y un `<audio>` dentro se cortaría cada vez. Aquí hay
 * un solo elemento de audio y una barra fija al pie que siguen sonando
 * mientras se navega.
 *
 * El audio sale de IndexedDB como `Blob` y se le da al elemento con una URL de
 * objeto: no hay red ni service worker de por medio. La posición de cada
 * capítulo se guarda, para retomarlo donde se dejó al salir del templo.
 */

import type { AudioTrack } from '../model/types.ts';
import { ICONS } from './icons.ts';

const POSITION_KEY = 'guia-viaje:audio-pos:';
const BACK = 15;
const FORWARD = 30;

export interface PlayerHost {
  /** La lista de capítulos del viaje abierto, en orden. */
  tracks: () => AudioTrack[];
  /** El archivo, o `undefined` si no está cargado en el teléfono. */
  blob: (file: string) => Promise<Blob | undefined>;
  has: (file: string) => boolean;
  /** Se llama cuando cambia lo que suena, para que las listas marquen el capítulo. */
  changed: (file: string | null) => void;
  error: (message: string) => void;
}

let host: PlayerHost;
let audio: HTMLAudioElement;
let bar: HTMLElement;
let current: AudioTrack | null = null;
let objectUrl: string | null = null;
let seeking = false;

const clock = (seconds: number): string => {
  if (!Number.isFinite(seconds)) return '–:––';
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const q = <T extends HTMLElement>(selector: string) => bar.querySelector<T>(selector)!;

export function initPlayer(h: PlayerHost): void {
  host = h;
  audio = new Audio();
  audio.preload = 'auto';

  bar = document.createElement('div');
  bar.id = 'player';
  bar.hidden = true;
  bar.innerHTML = `<input type="range" min="0" max="1000" value="0" aria-label="Position">
    <div class="row">
      <button class="main" data-p="toggle" aria-label="Play or pause">${ICONS.play}</button>
      <div class="title"><span class="name"></span><span class="time"></span></div>
      <button data-p="back" aria-label="Back ${BACK} seconds">−${BACK}</button>
      <button data-p="fwd" aria-label="Forward ${FORWARD} seconds">+${FORWARD}</button>
      <button data-p="next" aria-label="Next chapter">${ICONS.next}</button>
      <button data-p="close" aria-label="Close the player">${ICONS.close}</button>
    </div>`;
  document.body.appendChild(bar);

  bar.addEventListener('click', (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-p]');
    if (!button) return;
    // La barra no es parte de `#app`: que el clic no llegue a su manejador.
    event.stopPropagation();
    const what = button.dataset.p;
    if (what === 'toggle') toggle();
    if (what === 'back') skip(-BACK);
    if (what === 'fwd') skip(FORWARD);
    if (what === 'next') void next();
    if (what === 'close') close();
  });

  const range = q<HTMLInputElement>('input');
  range.addEventListener('input', () => {
    seeking = true;
    if (Number.isFinite(audio.duration)) q('.time').textContent = `${clock((Number(range.value) / 1000) * audio.duration)} / ${clock(audio.duration)}`;
  });
  range.addEventListener('change', () => {
    if (Number.isFinite(audio.duration)) audio.currentTime = (Number(range.value) / 1000) * audio.duration;
    seeking = false;
  });

  audio.addEventListener('timeupdate', () => {
    paint();
    if (current && Math.floor(audio.currentTime) % 5 === 0) savePosition();
  });
  audio.addEventListener('durationchange', paint);
  audio.addEventListener('play', paint);
  audio.addEventListener('pause', () => {
    savePosition();
    paint();
  });
  audio.addEventListener('ended', () => {
    // Terminado: la próxima vez empieza desde el principio.
    if (current) localStorage.removeItem(POSITION_KEY + current.file);
    paint();
  });
  audio.addEventListener('error', () => {
    if (current) host.error(`${current.title}: this audio file could not be played.`);
  });

  // Los mandos de la pantalla de bloqueo y de los auriculares.
  const session = navigator.mediaSession;
  if (session) {
    session.setActionHandler('play', () => void audio.play());
    session.setActionHandler('pause', () => audio.pause());
    session.setActionHandler('seekbackward', () => skip(-BACK));
    session.setActionHandler('seekforward', () => skip(FORWARD));
    session.setActionHandler('nexttrack', () => void next());
  }
}

/** Toca un capítulo: si ya es el que está puesto, alterna entre sonar y pausa. */
export async function playTrack(track: AudioTrack): Promise<void> {
  if (current?.file === track.file) {
    toggle();
    return;
  }
  const blob = await host.blob(track.file);
  if (!blob) {
    host.error(`${track.title}: the audio is not on this phone. Load it in Settings › Audio guide.`);
    return;
  }
  savePosition();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  // iOS no reproduce un blob sin tipo: los `.m4a` son audio/mp4.
  const typed = blob.type ? blob : new Blob([blob], { type: /\.mp3$/i.test(track.file) ? 'audio/mpeg' : 'audio/mp4' });
  objectUrl = URL.createObjectURL(typed);
  current = track;
  audio.src = objectUrl;

  const saved = Number(localStorage.getItem(POSITION_KEY + track.file));
  if (saved > 5) {
    audio.addEventListener('loadedmetadata', () => (audio.currentTime = Math.max(0, saved - 3)), { once: true });
  }

  bar.hidden = false;
  document.body.classList.add('playing');
  q('.name').textContent = track.title;
  if (navigator.mediaSession && 'MediaMetadata' in window) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: 'Audio guide' });
  }
  host.changed(track.file);
  try {
    await audio.play();
  } catch {
    // El navegador puede negar el arranque si no viene de un toque; la barra queda en pausa.
  }
  paint();
}

function toggle(): void {
  if (audio.paused) void audio.play();
  else audio.pause();
}

function skip(seconds: number): void {
  const end = Number.isFinite(audio.duration) ? audio.duration : Infinity;
  audio.currentTime = Math.min(end, Math.max(0, audio.currentTime + seconds));
}

/** El siguiente capítulo de la lista que esté cargado en el teléfono. */
async function next(): Promise<void> {
  if (!current) return;
  const tracks = host.tracks();
  const index = tracks.findIndex((t) => t.file === current!.file);
  const following = tracks.slice(index + 1).find((t) => host.has(t.file));
  if (following) await playTrack(following);
}

function close(): void {
  audio.pause();
  savePosition();
  audio.removeAttribute('src');
  audio.load();
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = null;
  current = null;
  bar.hidden = true;
  document.body.classList.remove('playing');
  host.changed(null);
}

function savePosition(): void {
  if (current && audio.currentTime > 0 && !audio.ended) {
    localStorage.setItem(POSITION_KEY + current.file, String(Math.floor(audio.currentTime)));
  }
}

function paint(): void {
  if (!current) return;
  q('.main').innerHTML = audio.paused ? ICONS.play : ICONS.pause;
  if (seeking) return;
  q('.time').textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
  q<HTMLInputElement>('input').value = Number.isFinite(audio.duration) && audio.duration > 0
    ? String(Math.round((audio.currentTime / audio.duration) * 1000))
    : '0';
}
