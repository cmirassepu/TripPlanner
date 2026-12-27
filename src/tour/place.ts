/**
 * Del GPS al recorrido: dónde cae una posición en la lámina y en el plan.
 *
 * La lámina no es un plano, así que no hay una proyección que valga. Se parte
 * de una aproximación lineal y se corrige con lo que cada parada se aparta de
 * ella, pesando más las cercanas: junto a una parada, el punto cae en ella.
 */
import { haversine } from '../core/geo.ts';
import type { Tour } from './model.ts';

export type Point = [number, number];

/** Más lejos que esto de todas las paradas, no tiene sentido situarlo. */
export const FAR = 2500;

const stopOf = (tour: Tour, id: string) => tour.stops.find((s) => s.id === id)!;

export function nearest(tour: Tour, ids: readonly string[], at: Point): { id: string; metres: number } {
  return ids
    .map((id) => ({ id, metres: haversine(stopOf(tour, id).coords, at) }))
    .reduce((a, b) => (b.metres < a.metres ? b : a));
}

export function toMap(tour: Tour, at: Point): Point {
  // Una pausa comparte sitio con otra parada: dos dibujos para un punto no valen.
  const known = tour.stops.filter((s) => s.kind !== 'break');
  const range = (f: (s: (typeof known)[number]) => number): Point => [Math.min(...known.map(f)), Math.max(...known.map(f))];
  const lat = range((s) => s.coords[0]);
  const lng = range((s) => s.coords[1]);
  const mx = range((s) => s.map[0]);
  const my = range((s) => s.map[1]);
  const rough = ([la, ln]: Point): Point => [
    mx[0] + ((ln - lng[0]) / (lng[1] - lng[0])) * (mx[1] - mx[0]),
    my[0] + ((lat[1] - la) / (lat[1] - lat[0])) * (my[1] - my[0]),
  ];
  const base = rough(at);
  let sum = 0;
  let dx = 0;
  let dy = 0;
  for (const s of known) {
    const w = 1 / Math.max(1, haversine(s.coords, at)) ** 2;
    const r = rough(s.coords);
    sum += w;
    dx += w * (s.map[0] - r[0]);
    dy += w * (s.map[1] - r[1]);
  }
  return [Math.round(base[0] + dx / sum), Math.round(base[1] + dy / sum)];
}

export interface Where {
  near: string;
  metres: number;
  far: boolean;
  /** La parada del plan delante de la que va la línea; `null`, al final. */
  before: string | null;
}

/** En qué punto del plan se está: junto a una parada o en el tramo que menos rodeo supone. */
export function whereInTour(tour: Tour, ids: readonly string[], at: Point): Where | null {
  if (!ids.length) return null;
  const n = nearest(tour, ids, at);
  const i = ids.indexOf(n.id);
  let before: string | null = ids[i + 1] ?? null;
  if (n.metres > 120) {
    let best = Infinity;
    ids.forEach((id, k) => {
      const to = stopOf(tour, id).coords;
      const from = k ? stopOf(tour, ids[k - 1]).coords : to;
      const detour = haversine(from, at) + haversine(at, to) - haversine(from, to);
      if (detour < best) {
        best = detour;
        before = id;
      }
    });
  }
  return { near: n.id, metres: n.metres, far: n.metres > FAR, before };
}

/**
 * La parada en la que parece estar, o `null`.
 *
 * El radio se estrecha donde las paradas están juntas: a mitad de camino entre
 * dos iglesias no se puede decir que se está en una. Una pausa no cuenta,
 * porque está donde otra parada.
 */
export function standingAt(tour: Tour, ids: readonly string[], at: Point, accuracy: number): string | null {
  const places = ids.filter((id) => stopOf(tour, id).kind !== 'break');
  if (!places.length) return null;
  const n = nearest(tour, places, at);
  const others = places.filter((id) => id !== n.id);
  const gap = others.length ? nearest(tour, others, stopOf(tour, n.id).coords).metres : Infinity;
  return n.metres <= Math.max(35, Math.min(80 + Math.min(accuracy, 60), gap / 2)) ? n.id : null;
}
