/**
 * El mapa ilustrado: la lámina con el recorrido encima, y los gestos.
 *
 * Se amplía cambiando el `viewBox`, no con una transformación de CSS: así el
 * dibujo sale nítido a cualquier tamaño.
 */
import { ART, SCENES } from './art.ts';
import { esc, type Lang, type Tour } from './model.ts';
import type { Point } from './place.ts';
import type { Progress } from './run.ts';

const W = 1000;
const H = 1360;
/** Píxeles de arriba que tapan los controles: con todo a la vista, la lámina empieza debajo. */
const TOP = 66;

/** Una curva suave que pasa por todos los puntos. */
export function curve(pts: readonly Point[]): string {
  let d = `M${pts[0].join(' ')}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, e] = [pts[i - 1] ?? pts[i], pts[i], pts[i + 1], pts[i + 2] ?? pts[i + 1]];
    const n = (v: number) => Math.round(v);
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${c.join(' ')}`;
  }
  return d;
}

const time = (ms: number): string => new Date(ms).toTimeString().slice(0, 5);

export function mapHtml(tour: Tour, p: Progress, lang: Lang, started: boolean): string {
  const stopOf = (id: string) => tour.stops.find((s) => s.id === id)!;
  const active = p.rows.filter((r) => r.state !== 'skipped');
  const target = (p.current ?? p.next)?.step.stop;

  const legs = active.slice(1).map((r, i) => {
    const from = active[i].step.stop;
    const to = r.step.stop;
    const via = tour.mapVia?.[`${from}>${to}`] ?? tour.mapVia?.[`*>${to}`] ?? [];
    const d = curve([stopOf(from).map, ...via, stopOf(to).map]);
    const done = r.state === 'past' || r.state === 'here';
    return `<path class="route halo${done ? ' done' : ''}" d="${d}"/><path class="route${done ? ' done' : ''}" d="${d}"/>`;
  });

  // De arriba abajo, para que lo de delante tape a lo de detrás.
  // Los nombres van en una capa aparte, encima de todos los dibujos.
  const labels: string[] = [];
  const stops = [...tour.stops].sort((a, b) => a.map[1] - b.map[1]).map((s) => {
    const i = p.rows.findIndex((r) => r.step.stop === s.id);
    const row = p.rows[i];
    const on = !!row && row.state !== 'skipped';
    const [x, y] = s.map;
    const name = esc(s.name[lang]);
    const mark = !on ? ''
      : `${started && s.id === target ? '<circle class="pulse" r="30"/>' : ''}<circle class="badge" r="27"/><text class="num" y="11">${row.state === 'past' ? '✓' : i + 1}</text>`;
    labels.push(`<g transform="translate(${x} ${y})" class="${on ? '' : 'off'}"><text class="label" y="${on ? 64 : 14}">${name}</text>${on ? `<text class="label when" y="94">${time(row.arrive)}</text>` : ''}</g>`);
    return `<a href="#/stop/${s.id}" class="${on ? '' : 'off'}" transform="translate(${x} ${y})" aria-label="${on ? `${i + 1}. ` : ''}${name}">
      <rect x="-100" y="-150" width="200" height="215" fill="transparent"/><g transform="translate(0 -26)">${ART[s.id] ?? ''}</g>${mark}</a>`;
  });

  return `<svg class="map" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(tour.title[lang])}">${SCENES[tour.scene ?? 'seville']}${legs.join('')}${stops.join('')}<g class="names" aria-hidden="true">${labels.join('')}</g>
    <g id="me" hidden><circle class="halo-me" r="46"/><circle class="dot" r="19"/></g></svg>`;
}

/** Lo que se ve de la lámina: arrastrar, pellizcar, doble toque y rueda. */
export class MapView {
  private svg: SVGSVGElement | null = null;
  private x = W / 2;
  private y = H / 2;
  private scale = 1;
  private fingers = new Map<number, Point>();
  private travelled = 0;
  private lastTap = 0;
  private frame = 0;

  /** Con un dedo encima no se repinta: se perdería el gesto. */
  get busy(): boolean {
    return this.fingers.size > 0;
  }

  attach(svg: SVGSVGElement | null): void {
    cancelAnimationFrame(this.frame);
    this.fingers.clear();
    this.svg = svg;
    if (!svg) return;
    svg.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(this.frame);
      if (!this.fingers.size) this.travelled = 0;
      this.fingers.set(e.pointerId, [e.clientX, e.clientY]);
    });
    svg.addEventListener('pointermove', (e) => this.move(e));
    for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) svg.addEventListener(end, (e) => this.lift(e));
    // Tras arrastrar, el dedo se levanta sobre un dibujo: eso no es tocarlo.
    svg.addEventListener('click', (e) => { if (this.travelled > 8) e.preventDefault(); }, true);
    svg.addEventListener('dragstart', (e) => e.preventDefault());
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoomAt(Math.exp(-e.deltaY / 400), [e.clientX, e.clientY]);
    }, { passive: false });
    this.apply();
  }

  /** Unidades de la lámina por píxel, y cuánta lámina cabe. */
  private size(): { unit: number; w: number; h: number } {
    const w = this.svg!.clientWidth || 1;
    const h = this.svg!.clientHeight || 1;
    const unit = Math.max(W / w, H / Math.max(200, h - TOP)) / this.scale;
    return { unit, w: w * unit, h: h * unit };
  }

  apply(): void {
    if (!this.svg) return;
    const { unit, w, h } = this.size();
    const top = -TOP * unit;
    const keep = (v: number, half: number, total: number) =>
      Math.min(Math.max(v, Math.min(half, total / 2)), Math.max(total - half, total / 2));
    this.x = keep(this.x, w / 2, W);
    this.y = top + keep(this.y - top, h / 2, H - top);
    this.svg.setAttribute('viewBox', `${this.x - w / 2} ${this.y - h / 2} ${w} ${h}`);
  }

  private zoomAt(k: number, [cx, cy]: Point): void {
    if (!this.svg) return;
    const box = this.svg.getBoundingClientRect();
    const px = cx - box.left - box.width / 2;
    const py = cy - box.top - box.height / 2;
    const before = this.size().unit;
    this.scale = Math.min(5, Math.max(1, this.scale * k));
    const after = this.size().unit;
    this.x += px * (before - after);
    this.y += py * (before - after);
    this.apply();
  }

  private glide(x: number, y: number, scale: number): void {
    cancelAnimationFrame(this.frame);
    const from = { x: this.x, y: this.y, s: this.scale };
    const t0 = performance.now();
    const step = (t: number) => {
      const k = matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : Math.min(1, Math.max(0, (t - t0) / 350));
      const e = 1 - (1 - k) ** 3;
      this.x = from.x + (x - from.x) * e;
      this.y = from.y + (y - from.y) * e;
      this.scale = from.s + (scale - from.s) * e;
      this.apply();
      if (k < 1) this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  zoom(k: number): void {
    this.glide(this.x, this.y, Math.min(5, Math.max(1, this.scale * k)));
  }

  focus([x, y]: Point): void {
    this.glide(x, y - 40, Math.max(2.2, this.scale));
  }

  private move(e: PointerEvent): void {
    const was = this.fingers.get(e.pointerId);
    if (!was) return;
    const now: Point = [e.clientX, e.clientY];
    const others = [...this.fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    this.travelled += Math.hypot(now[0] - was[0], now[1] - was[1]);
    this.fingers.set(e.pointerId, now);
    // Entre dos dedos, cada uno mueve la mitad: el centro es el punto medio.
    const share = others.length ? 0.5 : 1;
    const { unit } = this.size();
    this.x -= (now[0] - was[0]) * unit * share;
    this.y -= (now[1] - was[1]) * unit * share;
    if (others.length) {
      const o = others[0];
      const gap = (p: Point) => Math.max(20, Math.hypot(p[0] - o[0], p[1] - o[1]));
      this.zoomAt(gap(now) / gap(was), [(now[0] + o[0]) / 2, (now[1] + o[1]) / 2]);
    } else this.apply();
  }

  private lift(e: PointerEvent): void {
    if (!this.fingers.delete(e.pointerId) || e.type !== 'pointerup' || this.fingers.size || this.travelled > 8) return;
    if ((e.target as Element).closest('a')) return;
    if (e.timeStamp - this.lastTap < 320) {
      this.lastTap = 0;
      this.zoomAt(this.scale > 2.5 ? 0.01 : 2, [e.clientX, e.clientY]);
    } else this.lastTap = e.timeStamp;
  }
}
