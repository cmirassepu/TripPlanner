/**
 * El recorrido de un hotel: tipos y lógica pura.
 *
 * Es una página aparte de la app del viaje (`web/tour/`): quien escanea el QR
 * no ve Money, Bookings ni Lists, y el recorrido no tiene fechas ni reloj, sólo
 * paradas en orden.
 */

export type Lang = 'es' | 'en';
export type Text = Record<Lang, string>;

export interface Hotel {
  name: string;
  color: string;
  tour: string;
  active: boolean;
}

export interface TourAudio {
  file: string;
  seconds: number;
  bytes: number;
  /** Huella del contenido: si el audio cambia, cambia la URL y no sale el viejo. */
  v: string;
}

export interface TourStop {
  id: string;
  name: Text;
  teaser: Text;
  script: Text;
  coords: [number, number];
  /** Minutos a pie desde la parada anterior; `null` en la primera. */
  walk: number | null;
  audio?: Record<Lang, TourAudio>;
}

export interface Tour {
  id: string;
  title: Text;
  stops: TourStop[];
}

export type Route = { name: 'welcome' } | { name: 'list' } | { name: 'stop'; index: number };

export function parseRoute(hash: string, stops: number): Route {
  const [name, n] = hash.replace(/^#\/?/, '').split('/');
  if (name === 'stops') return { name: 'list' };
  if (name === 'stop') {
    const index = Number(n) - 1;
    return Number.isInteger(index) && index >= 0 && index < stops ? { name: 'stop', index } : { name: 'list' };
  }
  return { name: 'welcome' };
}

/** Español si es la primera lengua conocida del teléfono; si no, inglés. */
export function pickLang(saved: string | null, languages: readonly string[]): Lang {
  if (saved === 'es' || saved === 'en') return saved;
  for (const l of languages) {
    const base = l.toLowerCase().split('-')[0];
    if (base === 'es' || base === 'en') return base;
  }
  return 'en';
}

/** El hotel del QR, o `null` si no existe o su suscripción ha terminado. */
export function findHotel(hotels: Record<string, Hotel>, code: string | null): Hotel | null {
  if (!code || !Object.hasOwn(hotels, code)) return null;
  const hotel = hotels[code];
  return hotel.active ? hotel : null;
}

export const audioUrl = (a: TourAudio): string => `./audio/${a.file}?v=${a.v}`;

export function audiosOf(tour: Tour, lang: Lang): TourAudio[] {
  return tour.stops.flatMap((s) => (s.audio ? [s.audio[lang]] : []));
}

export const megabytes = (bytes: number): string => `${Math.max(0.1, bytes / 1_000_000).toFixed(1)} MB`;

export function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function mapsUrl([lat, lng]: [number, number]): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=walking`;
}

export const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
