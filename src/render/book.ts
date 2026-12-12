/**
 * El viaje como libro: la misma información del archivo, ordenada para leerla
 * y no para actuar. De aquí salen dos documentos:
 *
 *   · la guía ilustrada (una página HTML que se convierte en PDF para la
 *     tableta), con fotos, cada día y las reservas al final;
 *   · el libro de lectura (EPUB para el lector de tinta), sólo con los textos
 *     largos de cada sitio.
 *
 * Los dos comparten el orden: un capítulo por tramo del viaje (las estancias
 * seguidas en la misma zona), y dentro los sitios en el orden en que se
 * visitan. Un sitio sale una sola vez, en el primer tramo que lo toca.
 */

import type { Day, Photo, Place, Stay, TripPayload } from '../model/types.ts';
import { esc, pick } from './day.ts';
import { storyHtml } from './story.ts';
import { bookingsTable, costText, dayBlock, nights, shortDate, stayBlock } from './print.ts';

export interface Leg {
  area: string;
  from: string;
  to: string;
  stays: Stay[];
  days: Day[];
  /** Sitios con algo que contar, en orden de visita. */
  sights: Place[];
  /** Sitios donde comer que salen como opción en algún día del tramo. */
  food: Place[];
  /** Sitios de la zona que no están en ningún día. */
  nearby: Place[];
}

const hasText = (p: Place, lang: string) => !!(pick(p.deep, lang) || pick(p.story, lang));

/** Parte el viaje en tramos y reparte días y sitios, cada sitio una sola vez. */
export function legs(plan: TripPayload, lang = plan.primaryLanguage): Leg[] {
  const out: Leg[] = [];
  const stays = [...plan.stays].sort((a, b) => a.from.localeCompare(b.from));
  for (const stay of stays) {
    const last = out[out.length - 1];
    const area = stay.area ?? stay.name;
    if (last && last.area === area) {
      last.stays.push(stay);
      last.to = stay.to;
    } else {
      out.push({ area, from: stay.from, to: stay.to, stays: [stay], days: [], sights: [], food: [], nearby: [] });
    }
  }
  if (!out.length) return out;

  // Un día sin estancia (un día de vuelo) se queda en el tramo del día anterior.
  let current = out[0];
  for (const day of plan.days) {
    const leg = out.find((l) => l.stays.some((s) => s.id === day.stay));
    if (leg) current = leg;
    current.days.push(day);
  }

  const shown = new Set<string>();
  const hotels = new Set(plan.stays.map((s) => s.place).filter(Boolean));
  const take = (leg: Leg, id: string) => {
    const place = plan.places[id];
    if (!place || shown.has(id) || hotels.has(id) || !hasText(place, lang)) return;
    if (place.category === 'transport' || place.category === 'lodging') return;
    shown.add(id);
    (place.category === 'food' ? leg.food : leg.sights).push(place);
  };
  for (const leg of out) {
    for (const day of leg.days) {
      for (const w of day.waypoints) {
        take(leg, w.place);
        for (const c of w.choices ?? []) take(leg, c);
      }
    }
  }
  // Lo de la zona que no está en ningún día, en el primer tramo de esa zona.
  for (const leg of out) {
    for (const place of Object.values(plan.places)) {
      if (place.area !== leg.area || shown.has(place.id) || hotels.has(place.id) || !hasText(place, lang)) continue;
      if (place.category === 'transport' || place.category === 'lodging') continue;
      shown.add(place.id);
      leg.nearby.push(place);
    }
  }
  return out;
}

export function legTitle(leg: Leg): string {
  return leg.area;
}

export function legDates(leg: Leg): string {
  const first = leg.days[0]?.date ?? leg.from;
  const last = leg.days[leg.days.length - 1]?.date ?? leg.to;
  return first === last ? shortDate(first) : `${shortDate(first)} – ${shortDate(last)}`;
}

/** Todas las fotos de un sitio, la principal primero. */
export function photosOf(place: Place): Photo[] {
  return [place.photo, ...(place.gallery ?? [])].filter((p): p is Photo => !!p?.src);
}

/**
 * Cómo se pinta una foto. La guía la deja tal cual (`data:`); el libro la saca
 * a un archivo y devuelve su ruta.
 */
export type PhotoSrc = (photo: Photo) => string | null;

function figure(photo: Photo, lang: string, src: PhotoSrc, cls = ''): string {
  const url = src(photo);
  if (!url) return '';
  const caption = pick(photo.caption, lang);
  return `<figure${cls ? ` class="${cls}"` : ''}><img src="${esc(url)}" alt="${esc(caption ?? '')}"/><figcaption>${
    caption ? `${esc(caption)}. ` : ''
  }<span class="credit">${esc(photo.credit ?? '')}</span></figcaption></figure>`;
}

/** Horario y precio en una línea, para saber a qué atenerse sin abrir la app. */
function practical(place: Place, lang: string): string {
  const bits: string[] = [];
  const windows = place.hours?.default;
  if (windows && windows.length) {
    const allDay = windows.length === 1 && windows[0][0] === '00:00' && windows[0][1] >= '23:59';
    if (!allDay) bits.push(`Open ${windows.map((r) => r.join('–')).join(', ')}`);
  }
  const closed = Object.entries(place.hours?.byDay ?? {})
    .filter(([, v]) => v && v.length === 0)
    .map(([k]) => k);
  if (closed.length) bits.push(`closed ${closed.join(', ')}`);
  if (place.cost) {
    const cost = costText(place.cost);
    if (cost) bits.push(cost);
  }
  const note = pick(place.hours?.note, lang);
  if (note) bits.push(note);
  return bits.join(' · ');
}

export interface PlaceOptions {
  lang: string;
  src: PhotoSrc;
  /** Datos sueltos (`facts`) y línea de horario y precio. La guía sí; el libro no. */
  practical: boolean;
  /** Cuántas fotos como mucho. */
  photos: number;
}

/** Un sitio entero: foto, resumen, lo práctico, y el texto largo con las demás fotos repartidas. */
export function placeArticle(place: Place, o: PlaceOptions): string {
  const photos = photosOf(place).slice(0, o.photos);
  const deep = pick(place.deep, o.lang);
  const story = pick(place.story, o.lang);
  const line = o.practical ? practical(place, o.lang) : '';
  const facts = o.practical
    ? (place.facts ?? [])
        .map((f) => pick(f.text, o.lang))
        .filter((f): f is string => !!f && !/not checked|not verified|unverified/i.test(f))
    : [];
  const rest = photos.slice(1);

  return `<article class="place" id="p-${esc(place.id)}">
    <h3 class="name">${esc(place.name)}${place.nameLocal ? ` <span class="local">${esc(place.nameLocal)}</span>` : ''}</h3>
    ${photos[0] ? figure(photos[0], o.lang, o.src, 'lead') : ''}
    ${deep ? `<p class="deep">${esc(deep)}</p>` : ''}
    ${line ? `<p class="practical">${esc(line)}</p>` : ''}
    ${facts.length ? `<ul class="facts">${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    ${
      o.practical && place.tips?.length
        ? `<ul class="facts tips">${place.tips.map((t) => `<li>${esc(pick(t, o.lang) ?? '')}</li>`).join('')}</ul>`
        : ''
    }
    ${story ? `<div class="story">${demote(storyHtml(story))}</div>` : ''}
    ${rest.map((p) => figure(p, o.lang, o.src)).join('')}
  </article>`;
}

/** Los títulos del texto largo son `h3`; dentro de un sitio bajan a `h4`. */
const demote = (html: string) => html.replace(/<(\/?)h3>/g, '<$1h4>');

/** Un sitio en dos líneas: para dónde comer y lo que queda cerca. */
function placeBrief(place: Place, lang: string): string {
  const text = pick(place.deep, lang) ?? '';
  return `<p class="brief"><strong>${esc(place.name)}</strong>${place.nameLocal ? ` <span class="local">${esc(place.nameLocal)}</span>` : ''}${
    text ? `. ${esc(text)}` : ''
  }</p>`;
}

/* ── La guía ilustrada ───────────────────────────────────────────────── */

export interface BookOptions {
  lang?: string;
  version?: number;
  generatedAt?: string;
  /** Convierte el `data:` de una foto antes de meterla (p. ej. a JPEG). Por defecto, tal cual. */
  photo?: (src: string) => string | null;
}

export function renderGuide(plan: TripPayload, opts: BookOptions = {}): string {
  const lang = opts.lang ?? plan.primaryLanguage;
  const title = pick(plan.title, lang) ?? 'Trip';
  const all = legs(plan, lang);
  const bookings = [...(plan.bookings ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const stays = [...plan.stays].sort((a, b) => a.from.localeCompare(b.from));
  const src: PhotoSrc = (p) => (!p.src.startsWith('data:image/') ? null : opts.photo ? opts.photo(p.src) : p.src);
  const cover = plan.cover ?? all.flatMap((l) => l.sights).map((p) => p.photo).find((p): p is Photo => !!p?.src);
  const dayIndex = new Map(plan.days.map((d, i) => [d.id, i]));
  const stamp = [opts.version ? `trip file version ${opts.version}` : '', opts.generatedAt ?? ''].filter(Boolean).join(' · ');

  const chapters = all
    .map((leg, i) => {
      const o: PlaceOptions = { lang, src, practical: true, photos: 3 };
      return `<section class="leg" id="leg-${i}">
        <header class="leghead">
          <p class="eyebrow">Part ${i + 1} · ${esc(legDates(leg))}</p>
          <h2>${esc(legTitle(leg))}</h2>
          ${leg.stays
            .map(
              (s) =>
                `<p class="sleep">${esc(s.name)} · ${esc(shortDate(s.from))} → ${esc(shortDate(s.to))} · ${nights(s)}</p>`,
            )
            .join('')}
        </header>
        <h3 class="sub">Day by day</h3>
        ${leg.days.map((d) => dayBlock(plan, d, dayIndex.get(d.id) ?? 0, bookings, lang)).join('')}
        ${leg.sights.length ? `<h3 class="sub break">What you will see</h3>${leg.sights.map((p) => placeArticle(p, o)).join('')}` : ''}
        ${leg.food.length ? `<h3 class="sub">Where to eat</h3>${leg.food.map((p) => placeBrief(p, lang)).join('')}` : ''}
        ${
          leg.nearby.length
            ? `<h3 class="sub">Also nearby, not in the plan</h3>${leg.nearby.map((p) => placeBrief(p, lang)).join('')}`
            : ''
        }
      </section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · guide</title>
<style>${GUIDE_CSS}</style>
</head>
<body>
<section class="cover">
  ${cover ? `<img src="${esc(src(cover) ?? '')}" alt="">` : ''}
  <div class="covertext">
    <p class="eyebrow">${esc(shortDate(plan.startDate))} – ${esc(shortDate(plan.endDate))}</p>
    <h1>${esc(title)}</h1>
    <p class="meta">The guide${stamp ? ` · ${esc(stamp)}` : ''}</p>
  </div>
</section>

<section class="toc">
  <h2>The route</h2>
  <ol>${all
    .map(
      (leg, i) =>
        `<li><a href="#leg-${i}"><strong>${esc(legTitle(leg))}</strong> <span class="meta">${esc(legDates(leg))} · ${
          leg.days.length
        } day${leg.days.length === 1 ? '' : 's'}</span></a><br><span class="meta">${esc(
          leg.days.map((d) => pick(d.title, lang) ?? '').filter(Boolean).join(' · '),
        )}</span></li>`,
    )
    .join('')}</ol>
  <p><a href="#bookings">Flights, bookings and hotels</a> are at the end.</p>
</section>

${chapters}

<section class="leg" id="bookings">
  <header class="leghead"><h2>Flights, bookings and hotels</h2></header>
  ${bookings.length ? bookingsTable(plan, bookings, lang) : ''}
  <h3 class="sub">Hotels</h3>
  ${stays.map((s) => stayBlock(plan, s, lang)).join('')}
</section>
</body>
</html>`;
}

const GUIDE_CSS = `
@page{size:180mm 240mm;margin:13mm 13mm 15mm}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font:11.5pt/1.5 "Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Thonburi",serif;color:#1e1c18;margin:0 auto;max-width:154mm}
h1,h2,h3,h4,.eyebrow,.meta,.sleep,.time,.practical,figcaption,.today,.grid,.stay,.toc{font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Helvetica,Arial,"Thonburi",sans-serif}
a{color:inherit;text-decoration:none}
p{margin:0 0 6pt}
.meta{color:#6b655c;font-size:8.5pt;font-weight:400}
.eyebrow{font-size:8.5pt;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#b4552d;margin:0 0 3pt}
@page cover{margin:0}
.cover{page:cover;break-after:page;width:180mm;height:240mm;margin:0 0 0 calc(50% - 90mm);position:relative;overflow:hidden;background:#2a2622}
.cover img{width:100%;height:100%;object-fit:cover;display:block}
.covertext{position:absolute;left:0;right:0;bottom:0;padding:60mm 13mm 16mm;background:linear-gradient(transparent,rgba(0,0,0,.78));color:#fff}
.cover h1{font-size:34pt;line-height:1.05;margin:0 0 4pt}
.cover .eyebrow,.cover .meta{color:#fff}
.toc{break-after:page}
.toc h2,.leghead h2{font-size:24pt;line-height:1.1;margin:0 0 8pt}
.toc ol{padding-left:16pt;margin:0 0 12pt}
.toc li{margin:0 0 8pt;font-size:11pt}
.leg{break-before:page}
.leghead{border-bottom:2pt solid #b4552d;padding-bottom:6pt;margin-bottom:8pt}
.sleep{font-size:9pt;color:#6b655c;margin:0}
.sub{font-size:13pt;margin:14pt 0 4pt;color:#b4552d;break-after:avoid}
.sub.break{break-before:page;margin-top:0}
.day{padding:7pt 0;border-bottom:.75pt solid #d8d2c6}
.day h3{font-size:11.5pt;margin:0 0 2pt;break-after:avoid}
.today{font-size:9pt;font-weight:600;border-left:2.5pt solid #b4552d;padding-left:5pt;margin:3pt 0}
.intro{font-size:10pt;color:#3d3932;margin:3pt 0}
.stops{width:100%;border-collapse:collapse;margin-top:3pt;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,"Thonburi",sans-serif;font-size:9.5pt;line-height:1.35}
.stops td{vertical-align:top;padding:2.5pt 0;border-top:.5pt solid #e6e1d6}
.stops tr{break-inside:avoid}
.time{white-space:nowrap;width:1%;padding-right:8pt!important;font-weight:700;font-variant-numeric:tabular-nums}
.note{font-size:8.5pt;color:#3d3932}
.warn{font-size:8.5pt;font-weight:700;color:#8c2f24}
.place{margin:0 0 16pt;padding-top:4pt}
.place .name{font-size:16pt;line-height:1.15;margin:0 0 5pt;break-after:avoid}
.local{font-weight:400;color:#6b655c;font-size:.8em}
.place h4{font-size:9pt;letter-spacing:.07em;text-transform:uppercase;color:#b4552d;margin:9pt 0 2pt;break-after:avoid}
.deep{font-size:12pt}
.practical{font-size:9pt;color:#3d3932;background:#f6f1e7;border-radius:4pt;padding:4pt 7pt}
.facts{font-size:9.5pt;margin:0 0 6pt;padding-left:13pt;color:#3d3932;font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif}
.story ul{padding-left:14pt;margin:0 0 6pt}
figure{margin:6pt 0 8pt;break-inside:avoid}
figure img{display:block;width:100%;max-height:66mm;object-fit:cover;border-radius:5pt}
figure.lead img{max-height:78mm}
figcaption{font-size:8pt;color:#6b655c;margin-top:2pt}
.credit{opacity:.8}
.brief{font-size:10.5pt;margin:0 0 5pt}
.grid{width:100%;border-collapse:collapse;font-size:9.5pt;line-height:1.35}
.grid th{text-align:left;font-size:8.5pt;border-bottom:1pt solid #1e1c18;padding:2pt 4pt}
.grid td{vertical-align:top;padding:4pt;border-bottom:.5pt solid #c9c3b6}
.grid tr{break-inside:avoid}
.grid ul{margin:2pt 0 0;padding-left:12pt;font-size:8.5pt}
.when{white-space:nowrap;width:1%}
.ref{font:700 10.5pt/1.2 ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}
.flag{border:1pt solid #8c2f24;color:#8c2f24;padding:0 3pt;font-size:8pt}
.stay{break-inside:avoid;padding:5pt 0;border-bottom:.5pt solid #c9c3b6;font-size:9.5pt;line-height:1.35}
.stay h3{font-size:11pt;margin:0 0 2pt}
.stay dl{display:grid;grid-template-columns:auto 1fr;gap:1pt 8pt;margin:2pt 0 0}
.stay dt{color:#6b655c;font-size:8.5pt}
.stay dd{margin:0}
.stay .local{font-size:12pt;color:#1e1c18}
`;

/* ── El libro de lectura ─────────────────────────────────────────────── */

export interface ReaderChapter {
  title: string;
  /** Cuerpo XHTML del capítulo, sin `<html>`. */
  body: string;
}

/**
 * Los capítulos del libro de lectura: por cada tramo, de qué va cada día en
 * dos líneas y después los textos largos de los sitios. Sin horas, reservas
 * ni datos prácticos: eso es de la app y del papel.
 */
export function readerChapters(plan: TripPayload, src: PhotoSrc, lang = plan.primaryLanguage): ReaderChapter[] {
  const o: PlaceOptions = { lang, src, practical: false, photos: 3 };
  return legs(plan, lang)
    .map((leg, i) => {
      const places = [...leg.sights, ...leg.nearby.filter((p) => pick(p.story, lang))];
      const days = leg.days
        .map((d) => {
          const intro = pick(d.intro, lang);
          return `<h3>${esc(shortDate(d.date))} · ${esc(pick(d.title, lang) ?? '')}</h3>${intro ? `<p>${esc(intro)}</p>` : ''}`;
        })
        .join('');
      const food = leg.food.length
        ? `<h2>Where to eat</h2>${leg.food.map((p) => placeBrief(p, lang)).join('')}`
        : '';
      return {
        title: `${legTitle(leg)} · ${legDates(leg)}`,
        body: `<p class="eyebrow">Part ${i + 1} · ${esc(legDates(leg))}</p>
          <h1>${esc(legTitle(leg))}</h1>
          <h2>The days</h2>${days}
          ${places.length ? `<h2>The places</h2>${places.map((p) => placeArticle(p, o)).join('')}` : ''}
          ${food}`,
      };
    });
}

export const READER_CSS = `
body{font-family:serif;line-height:1.5}
h1{font-size:1.7em;margin:0 0 .6em}
h2{font-size:1.25em;margin:1.6em 0 .5em;border-bottom:1px solid #999}
h3{font-size:1.05em;margin:1.3em 0 .3em}
h3.name{font-size:1.35em;margin-top:2em;page-break-before:always}
h4{font-size:.85em;text-transform:uppercase;letter-spacing:.06em;margin:1.2em 0 .2em}
p{margin:0 0 .7em}
.eyebrow{font-size:.8em;text-transform:uppercase;letter-spacing:.08em}
.local{font-weight:normal;font-size:.8em}
.deep{font-style:italic}
figure{margin:1em 0;text-align:center}
img{max-width:100%}
figcaption{font-size:.75em}
.credit{font-size:.9em}
`;
