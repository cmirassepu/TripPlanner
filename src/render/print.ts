/**
 * La copia en papel del viaje entero.
 *
 * Es el plan B si el teléfono muere, se pierde o la app falla: una sola página
 * HTML pensada para imprimir, sin fotos ni nada que tocar. Primero lo que hay
 * que poder enseñar en un mostrador (vuelos y reservas con su referencia,
 * hoteles con su confirmación, dirección y teléfono, y el nombre en escritura
 * local para el taxista) y después cada día con sus horas.
 *
 * `renderDay` hace algo parecido para un día suelto, pero no lleva reservas ni
 * hoteles, que es justo lo que no se puede reconstruir de memoria.
 */

import type { Booking, Day, Place, Stay, TripPayload, Waypoint } from '../model/types.ts';
import { computeSchedule } from '../core/schedule.ts';
import { formatClock } from '../core/time.ts';
import { windowsFor } from '../core/hours.ts';
import { esc, pick } from './day.ts';

export interface PrintOptions {
  lang?: string;
  /** Versión del archivo de viaje, para saber de cuándo es el papel. */
  version?: number;
  /** Cuándo se generó, ya en texto. */
  generatedAt?: string;
}

export function renderPrint(plan: TripPayload, opts: PrintOptions = {}): string {
  const lang = opts.lang ?? plan.primaryLanguage;
  const title = pick(plan.title, lang) ?? 'Trip';
  const stamp = [opts.version ? `trip file version ${opts.version}` : '', opts.generatedAt ?? '']
    .filter(Boolean)
    .join(' · ');

  const bookings = [...(plan.bookings ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const stays = [...plan.stays].sort((a, b) => a.from.localeCompare(b.from));

  return `<!doctype html>
<html lang="${esc(lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · printed copy</title>
<style>${PRINT_CSS}</style>
</head>
<body>
<header>
  <h1>${esc(title)}</h1>
  <p class="meta">${esc(shortDate(plan.startDate))} – ${esc(shortDate(plan.endDate))} · printed copy${
    stamp ? ` · ${esc(stamp)}` : ''
  }</p>
</header>

<section>
  <h2>Flights and bookings</h2>
  ${bookings.length ? bookingsTable(plan, bookings, lang) : '<p class="meta">None recorded.</p>'}
</section>

${insuranceBlock(plan, lang)}

<section>
  <h2>Hotels</h2>
  ${stays.map((s) => stayBlock(plan, s, lang)).join('')}
</section>

<section class="days">
  <h2>Day by day</h2>
  ${plan.days.map((d, i) => dayBlock(plan, d, i, bookings, lang)).join('')}
</section>
</body>
</html>`;
}

/* ── Reservas ────────────────────────────────────────────────────────── */

const STATUS: Record<string, string> = { pending: 'NOT CONFIRMED', todo: 'NOT BOOKED' };

export function bookingsTable(plan: TripPayload, bookings: Booking[], lang: string): string {
  const rows = bookings
    .map((b) => {
      const place = b.place ? plan.places[b.place] : undefined;
      const lines = (b.lines ?? []).map((l) => pick(l, lang)).filter((l): l is string => !!l);
      const where = place ? [place.address, place.contact?.phone].filter(Boolean).join(' · ') : '';
      const flag = b.status && STATUS[b.status] ? `<strong class="flag">${STATUS[b.status]}</strong> ` : '';
      return `<tr>
        <td class="when">${esc(shortDate(b.date))}</td>
        <td>${flag}<strong>${esc(pick(b.title, lang) ?? b.id)}</strong>${
          b.provider ? `<br><span class="meta">${esc(b.provider)}</span>` : ''
        }${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${
          where ? `<p class="meta">${esc(where)}</p>` : ''
        }</td>
        <td class="ref">${b.ref ? esc(b.ref) : '—'}</td>
      </tr>`;
    })
    .join('');
  return `<table class="grid"><thead><tr><th>Date</th><th>What</th><th>Reference</th></tr></thead><tbody>${rows}</tbody></table>`;
}

/* ── Seguros ─────────────────────────────────────────────────────────── */

/** Los seguros en papel: póliza, teléfonos y qué hacer. Nada si el viaje no trae ninguno. */
export function insuranceBlock(plan: TripPayload, lang: string): string {
  const list = plan.insurance ?? [];
  if (!list.length) return '';
  const blocks = list
    .map((ins) => {
      const lines = (ins.lines ?? []).map((l) => pick(l, lang)).filter((l): l is string => !!l);
      const rows = [
        ins.ref ? `<dt>Policy</dt><dd class="ref">${esc(ins.ref)}</dd>` : '',
        ins.provider ? `<dt>With</dt><dd>${esc(ins.provider)}</dd>` : '',
        ...(ins.phones ?? []).map((ph) => `<dt>${esc(pick(ph.label, lang) ?? 'Phone')}</dt><dd>${esc(ph.number)}</dd>`),
      ].join('');
      return `<div class="stay">
    <h3>${esc(pick(ins.title, lang) ?? ins.id)}</h3>
    <dl>${rows}</dl>
    ${lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
  </div>`;
    })
    .join('');
  return `<section>
  <h2>Insurance</h2>
  ${blocks}
</section>`;
}

/* ── Hoteles ─────────────────────────────────────────────────────────── */

export function stayBlock(plan: TripPayload, stay: Stay, lang: string): string {
  const place = stay.place ? plan.places[stay.place] : undefined;
  const local = [place?.nameLocal, place?.addressLocal].filter((s): s is string => !!s);
  const notes = pick(stay.notes, lang);
  const rows = [
    stay.confirmation ? `<dt>Confirmation</dt><dd class="ref">${esc(stay.confirmation)}</dd>` : '',
    place?.address ? `<dt>Address</dt><dd>${esc(place.address)}</dd>` : '',
    local.length ? `<dt>For the taxi</dt><dd class="local">${local.map(esc).join('<br>')}</dd>` : '',
    place?.contact?.phone ? `<dt>Phone</dt><dd>${esc(place.contact.phone)}</dd>` : '',
    place?.coords ? `<dt>Coordinates</dt><dd>${place.coords[0]}, ${place.coords[1]}</dd>` : '',
    notes ? `<dt>Notes</dt><dd>${esc(notes)}</dd>` : '',
  ].join('');
  return `<div class="stay">
    <h3>${esc(stay.name)} <span class="meta">${esc(shortDate(stay.from))} → ${esc(shortDate(stay.to))} · ${nights(
      stay,
    )}${stay.area ? ` · ${esc(stay.area)}` : ''}</span></h3>
    <dl>${rows}</dl>
  </div>`;
}

export function nights(stay: Stay): string {
  const n = Math.round((Date.parse(`${stay.to}T00:00:00Z`) - Date.parse(`${stay.from}T00:00:00Z`)) / 86_400_000);
  return `${n} night${n === 1 ? '' : 's'}`;
}

/* ── Días ────────────────────────────────────────────────────────────── */

export function dayBlock(plan: TripPayload, day: Day, index: number, bookings: Booking[], lang: string): string {
  const schedule = computeSchedule(day);
  const stay = plan.stays.find((s) => s.id === day.stay);
  const todays = bookings.filter((b) => b.date === day.date);
  const intro = pick(day.intro, lang);

  const rows = schedule.stops
    .map(({ waypoint, arrive, leave }, i) => stopRow(plan, day, waypoint, arrive, leave, i === 0, lang))
    .join('');

  return `<article class="day">
    <h3>${esc(shortDate(day.date))} · Day ${index + 1} · ${esc(pick(day.title, lang) ?? '')}</h3>
    ${stay ? `<p class="meta">Sleeping at ${esc(stay.name)}</p>` : ''}
    ${
      todays.length
        ? `<p class="today">${todays
            .map((b) => `${esc(pick(b.title, lang) ?? b.id)}${b.ref ? ` · ref <strong>${esc(b.ref)}</strong>` : ''}`)
            .join('<br>')}</p>`
        : ''
    }
    ${intro ? `<p class="intro">${esc(intro)}</p>` : ''}
    ${rows ? `<table class="stops"><tbody>${rows}</tbody></table>` : '<p class="meta">No stops planned.</p>'}
  </article>`;
}

function stopRow(
  plan: TripPayload,
  day: Day,
  w: Waypoint,
  arrive: number,
  leave: number,
  first: boolean,
  lang: string,
): string {
  const place: Place | undefined = plan.places[w.place];
  const time = w.duration > 0 && !first ? `${clock(arrive)}–${clock(leave)}` : clock(first ? leave : arrive);
  const travel =
    !first && w.travelFrom > 0 ? `${w.travelFrom} min${w.travelMode ? ` ${MODES[w.travelMode] ?? w.travelMode}` : ''}` : '';
  const anchor = w.anchor ? anchorText(w.anchor, lang) : '';
  const windows = place ? windowsFor(place.hours, day.date) : null;
  // «Abierto todo el día» no ayuda a decidir nada en papel: se calla.
  const allDay = windows?.length === 1 && windows[0][0] === '00:00' && windows[0][1] >= '23:59';
  const hours =
    windows === null || allDay
      ? ''
      : windows.length === 0
        ? 'Closed today'
        : `Open ${windows.map((r) => r.join('–')).join(', ')}`;
  const cost = place?.cost ? costText(place.cost) : '';
  const notes = (w.notes ?? [])
    .map((n) => ({ type: n.type, text: pick(n.text, lang) }))
    .filter((n): n is { type: typeof n.type; text: string } => !!n.text && !/^Estimated times, not verified$/i.test(n.text));
  const choices = (w.choices ?? [])
    .map((id) => plan.places[id])
    .filter((p): p is Place => !!p)
    .map((p) => p.name);
  // Cómo llegar: en papel va entero, porque es justo lo que se mira sin batería.
  const how = w.getThere ?? null;
  const steps = (how?.steps ?? []).map((st) => pick(st, lang)).filter((t): t is string => !!t);
  const alts = (how?.alternatives ?? []).map((a) => pick(a, lang)).filter((t): t is string => !!t);
  const route = how
    ? `<div class="route"><strong>Getting here: ${esc(pick(how.summary, lang) ?? '')}</strong>${
        steps.length ? `<ol>${steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : ''
      }${alts.map((t) => `<div class="note">Or: ${esc(t)}</div>`).join('')}</div>`
    : '';
  const small = [travel && `→ ${travel}`, anchor, hours, cost].filter(Boolean).join(' · ');

  return `<tr>
    <td class="time">${time}</td>
    <td>
      <strong>${esc(place?.name ?? w.place)}</strong>${place?.nameLocal ? ` <span class="local">${esc(place.nameLocal)}</span>` : ''}
      ${small ? `<div class="meta">${esc(small)}</div>` : ''}
      ${notes.map((n) => `<div class="${n.type === 'warn' ? 'warn' : 'note'}">${n.type === 'warn' ? '! ' : ''}${esc(n.text)}</div>`).join('')}
      ${choices.length ? `<div class="note">Options: ${esc(choices.join(' · '))}</div>` : ''}
      ${route}
    </td>
  </tr>`;
}

/** La etiqueta del ancla con su hora; si la etiqueta ya la dice, no se repite. */
function anchorText(anchor: NonNullable<Waypoint['anchor']>, lang: string): string {
  const label = pick(anchor.label, lang) ?? ANCHORS[anchor.type] ?? anchor.type;
  const text = label.includes(anchor.time) ? label : `${label} ${anchor.time}`;
  return `${text}${anchor.hard ? ' (fixed)' : ''}`;
}

const MODES: Record<string, string> = {
  walking: 'on foot',
  driving: 'by car',
  transit: 'by public transport',
  cycling: 'by bike',
  flight: 'flight',
};

const ANCHORS: Record<string, string> = {
  closing: 'Closes',
  opening: 'Opens',
  departure: 'Departs',
  booking: 'Booked for',
  transport: 'Leaves',
};

export function costText(cost: NonNullable<Place['cost']>): string {
  const one = (n: number | null) => (n === null ? null : n === 0 ? 'free' : `${n}`);
  const parts = [one(cost.adult), one(cost.child)].filter((p): p is string => p !== null);
  if (!parts.length) return '';
  if (parts.every((p) => p === 'free')) return 'Free';
  return `${cost.currency} ${parts.join(' / ')} (adult / child)`;
}

/** Una hora del día; pasada la medianoche lo dice, en vez de envolver en silencio. */
function clock(minutes: number): string {
  return `${formatClock(minutes)}${minutes >= 1440 ? ' +1' : ''}`;
}

export function shortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

const PRINT_CSS = `
@page{size:A4;margin:12mm}
*{box-sizing:border-box}
body{font:10pt/1.35 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,"Thonburi","Noto Sans Thai",sans-serif;color:#000;margin:0 auto;max-width:190mm;padding:8mm}
@media print{body{padding:0;max-width:none}}
h1{font-size:18pt;margin:0}
h2{font-size:13pt;margin:14pt 0 6pt;padding-bottom:2pt;border-bottom:1.5pt solid #000}
h3{font-size:11pt;margin:0 0 2pt}
p{margin:2pt 0}
.meta{color:#444;font-size:8.5pt;font-weight:400}
.grid{width:100%;border-collapse:collapse}
.grid th{text-align:left;font-size:8.5pt;border-bottom:1pt solid #000;padding:2pt 4pt}
.grid td{vertical-align:top;padding:4pt;border-bottom:.5pt solid #999}
.grid tr{break-inside:avoid}
.grid ul{margin:2pt 0 0;padding-left:12pt;font-size:8.5pt}
.when{white-space:nowrap;width:1%}
.ref{font:700 11pt/1.2 ui-monospace,Menlo,Consolas,monospace;white-space:nowrap}
.flag{border:1pt solid #000;padding:0 3pt;font-size:8pt}
.stay{break-inside:avoid;padding:5pt 0;border-bottom:.5pt solid #999}
.stay dl{display:grid;grid-template-columns:auto 1fr;gap:1pt 8pt;margin:2pt 0 0}
.stay dt{color:#444;font-size:8.5pt}
.stay dd{margin:0}
.local{font-size:12pt}
.days h2{break-before:page}
.day{padding:7pt 0;border-bottom:1pt solid #000}
.day h3{break-after:avoid}
.today{font-weight:600;border-left:2.5pt solid #000;padding-left:5pt;margin:3pt 0}
.intro{font-size:8.5pt;color:#333;margin:3pt 0}
.stops{width:100%;border-collapse:collapse;margin-top:3pt}
.stops td{vertical-align:top;padding:2.5pt 0;border-top:.5pt solid #ccc}
.stops tr{break-inside:avoid}
.time{white-space:nowrap;width:1%;padding-right:8pt!important;font-weight:700;font-variant-numeric:tabular-nums}
.note{font-size:8.5pt}
.warn{font-size:8.5pt;font-weight:700}
.route{font-size:8.5pt;margin-top:2pt;padding-left:6pt;border-left:1.5pt solid #bbb}
.route ol{margin:1pt 0 0;padding-left:13pt}
`;
