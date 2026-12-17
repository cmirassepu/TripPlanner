/**
 * Hoja de estilos única, compartida por el render estático y por la app.
 *
 * Vive en TypeScript en vez de en un `.css` porque el paso de construcción la
 * escribe a `web/app.css` y el render estático la incrusta: una sola fuente,
 * dos destinos.
 *
 * Sólo hay tema claro: la guía se usa a la luz del día, y la versión oscura
 * salía sombría. Cada zona del viaje tiene su color (`--a`); la pantalla del
 * día toma el de la zona en la que se duerme.
 */

export const TOKENS = `
:root{
  --bg:#FDFBF7; --card:#fff; --ink:#1E1C18; --muted:#726C62; --line:#EAE4DA;
  --a:#C65D21; --a-ink:color-mix(in srgb,var(--a) 70%,black); --a-soft:color-mix(in srgb,var(--a) 13%,white);
  --accent:var(--a);
  --warn:#8a5a00; --warn-bg:#fdf3dc; --bad:#8c2f24; --bad-bg:#fbe9e6;
  --good:#1d5e33; --good-bg:#e4f2e8;
  --display:"Bricolage Grotesque",-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;
  --safe-top:env(safe-area-inset-top,0px); --safe-bottom:env(safe-area-inset-bottom,0px);
  color-scheme:light;
}
`;

/** Estilos del día: los usa igual el HTML exportado que la pantalla del día. */
export const DAY_STYLE = `
*{box-sizing:border-box}
body{margin:0;padding:1.25rem;background:var(--bg);color:var(--ink);font:1rem/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;max-width:44rem;margin-inline:auto;-webkit-text-size-adjust:100%}
h1,h2,h3{font-family:var(--display);letter-spacing:-.015em;text-wrap:balance}
h1{font-size:1.85rem;line-height:1.12;margin:.2rem 0}
h2{font-size:1.25rem;line-height:1.25;margin:0}
h2.alt{font-size:1.05rem;font-weight:500;color:var(--muted);margin:.1rem 0 0}
h3{font-size:1.05rem;line-height:1.3;margin:0 0 .15rem}
.date{text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--muted);margin:0}
.start{color:var(--muted);font-size:.9rem;margin:.5rem 0 0}
.intro{margin:1rem 0 0;padding:.85rem 1rem;background:var(--card);border-radius:.7rem}
.intro p{margin:0}
.timeline{list-style:none;margin:1.5rem 0 0;padding:0}
.stop{display:grid;grid-template-columns:4.5rem 1fr;gap:.9rem;background:var(--card);border-radius:.7rem;padding:.9rem 1rem;margin:0 0 .7rem;position:relative}
.stop.optional{opacity:.82;border:1px dashed var(--line)}
.travel{grid-column:1/-1;margin:-.2rem 0 .2rem;font-size:.78rem;color:var(--muted);text-transform:lowercase}
.when{text-align:right;border-right:2px solid var(--line);padding-right:.9rem}
.when strong{display:block;font-variant-numeric:tabular-nums;font-size:1.05rem}
.when span{font-size:.75rem;color:var(--muted)}
.meta{margin:0;font-size:.85rem;color:var(--muted)}
.hours{margin-left:.4rem}
.hours.unknown{font-style:italic}
.local{font-weight:400;color:var(--muted);font-size:.9rem}
.anchor{margin:.45rem 0 0;font-size:.85rem;font-weight:600;color:var(--a-ink)}
.anchor.hard::before{content:"◆ "}
.anchor.soft::before{content:"◇ "}
.conflict{margin:.5rem 0 0;padding:.5rem .65rem;background:var(--bad-bg);color:var(--bad);border-radius:.4rem;font-size:.85rem;font-weight:600}
.unknown-hours{margin:.5rem 0 0;padding:.5rem .65rem;background:var(--warn-bg);color:var(--warn);border-radius:.4rem;font-size:.85rem}
.dog{margin:.45rem 0 0;font-size:.83rem;color:var(--muted)}
ul.notes,ul.facts{margin:.5rem 0 0;padding:0;list-style:none;font-size:.86rem}
ul.notes li,ul.facts li{margin:.3rem 0;padding-left:1.1rem;position:relative}
.note::before{content:"·";position:absolute;left:.25rem}
.note.warn::before{content:"!";color:var(--warn);font-weight:700}
.note.dog::before{content:"~"}
.fact::before{content:"·";position:absolute;left:.25rem}
.fact.unverified{color:var(--muted)}
.badge{display:inline-block;margin-left:.4rem;padding:.05rem .4rem;border:1px solid currentColor;border-radius:.5rem;font-size:.68rem;text-transform:uppercase;letter-spacing:.04em;opacity:.85}
.src{margin-left:.4rem;font-size:.72rem;color:var(--muted)}
.alt{color:var(--muted);font-size:.9em}
ul.notes .alt,ul.facts .alt{display:block}
.deep{margin:.6rem 0 0;font-size:.88rem;color:var(--muted)}
.deep p{margin:.3rem 0 0}
.broken{background:var(--bad-bg);color:var(--bad)}
`;

/** Cromo de la app: barra, avisos, librería, pantallas. No lo usa el HTML exportado. */
export const APP_STYLE = `
@font-face{font-family:"Bricolage Grotesque";src:url(./fonts/bricolage-latin.woff2) format("woff2");font-weight:600 700;font-style:normal;font-display:swap}
body{padding:0}
#app{padding:calc(.5rem + var(--safe-top)) 1rem calc(4rem + var(--safe-bottom));max-width:30rem;margin-inline:auto}
/*
 * Una franja opaca, del color del fondo y de lado a lado, pegada arriba. Con
 * la barra de estado opaca de iOS (el estilo «default» de index.html) mide
 * 12px: iOS 26+ toma ese borde liso como el color de arriba y no difumina lo
 * que pasa por debajo. En las instalaciones antiguas, con la barra
 * transparente, cubre además el hueco de la hora y la batería. Sólo se quita
 * con la portada a la vista, arriba del todo.
 */
body::before{content:"";position:fixed;top:0;left:0;right:0;height:max(12px,var(--safe-top));background:var(--bg);z-index:2;pointer-events:none}
html:not(.scrolled):has(#app .cover) body::before{display:none}
/*
 * Al bajar, la franja crece hasta la mitad de la barra de arriba (y, en un
 * día, hasta la mitad de las pestañas): así nada asoma por los huecos entre la
 * barra y las pestañas ni se ve un título cortado por detrás. Va por debajo de
 * la barra (z 3) y de las pestañas (z 2, después en el documento).
 */
html.scrolled body::before{height:calc(var(--safe-top) + 2rem)}
html.scrolled:has(#app .tabs) body::before{height:calc(var(--safe-top) + 1rem + 40px + 1.6rem)}
button{font:inherit;color:inherit;background:none;border:none;padding:0;cursor:pointer;text-align:left}
a{color:inherit}
img{display:block;max-width:100%}
p{margin:0}
.eyebrow{font-size:.72rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:0}
.eyebrow.a{color:var(--a-ink)}

/* barra de arriba: no es una banda, sino controles sueltos que flotan al bajar.
   La barra en sí es transparente y deja pasar los toques; al bajar, el título
   se aparta y queda sólo la pastilla de volver (y las flechas, si las hay). */
.bar{display:flex;align-items:center;justify-content:space-between;gap:.6rem;padding:.6rem 0 .4rem;position:sticky;top:var(--safe-top);z-index:3;pointer-events:none}
.bar>*{pointer-events:auto}
.bar h1{font-size:1.35rem;flex:1;margin:0}
.bar h1,.bar .eyebrow{transition:opacity .2s}
.scrolled .bar h1,.scrolled .bar .eyebrow{opacity:0;pointer-events:none}
.glass{background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);transition:box-shadow .2s}
.scrolled .glass{box-shadow:0 3px 14px rgba(30,28,24,.12)}
.back{display:inline-flex;align-items:center;gap:.15rem;font-weight:700;color:var(--a-ink);min-height:40px;max-width:70%;padding:0 .9rem 0 .5rem;border:1px solid var(--line);border-radius:2rem;text-decoration:none;font-size:.9rem;white-space:nowrap}
.back .lbl{overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:16rem;transition:max-width .2s}
/* al bajar por un día, el botón de volver se queda en la flecha y deja sitio a la etiqueta del día */
.where{flex:1;min-width:0;min-height:40px;padding:0 .4rem;border:1px solid var(--line);border-radius:2rem;display:flex;flex-direction:column;justify-content:center;align-items:center;line-height:1.2;color:var(--ink);opacity:0;pointer-events:none;transition:opacity .2s,box-shadow .2s}
.where span{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.where .d{font-size:.72rem;font-weight:700;letter-spacing:.03em;color:var(--a-ink)}
.where .a{font-size:.95rem;font-weight:800;color:var(--ink)}
.scrolled .where{opacity:1;pointer-events:auto}
.back .short{max-width:0;overflow:hidden;white-space:nowrap;transition:max-width .2s}
.scrolled .bar.day .back .lbl{max-width:0}
.scrolled .bar.day .back .short{max-width:4rem}
/* En un día o una parada, al bajar, los tres controles se funden en una sola
   pastilla: así el texto de debajo no asoma entre ellos. */
.bar.day{margin:0 -.4rem;padding:.5rem .4rem calc(.5rem - 2px);border:1px solid transparent;border-radius:2rem;transition:background-color .2s,border-color .2s,box-shadow .2s}
.scrolled .bar.day{pointer-events:auto;background:color-mix(in srgb,var(--bg) 97%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.2);backdrop-filter:blur(14px) saturate(1.2);border-color:var(--line);box-shadow:0 3px 14px rgba(30,28,24,.12)}
.scrolled .bar.day .back,.scrolled .bar.day .where,.scrolled .bar.day .chip{border-color:transparent;background:transparent;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
.back svg{width:18px;height:18px;flex:none}
.arrows{display:flex;gap:.4rem}
.arrows .chip{width:40px;height:40px;padding:0;border-radius:50%;display:grid;place-items:center}
.arrows svg{width:16px;height:16px}
.chip{display:inline-flex;align-items:center;gap:.35rem;padding:.3rem .7rem;border:1px solid var(--line);border-radius:2rem;font-size:.8rem;font-weight:600;background:var(--card);text-decoration:none}
.chip[aria-pressed=true]{background:var(--a);color:#fff;border-color:var(--a)}
.chip.off{opacity:.3}
.chip img{width:24px;height:24px;border-radius:50%;object-fit:cover;margin-left:-.5rem}
.tabs{display:flex;gap:.25rem;margin:.9rem 0 1rem;padding:.25rem;background:var(--card);border:1px solid var(--line);border-radius:2rem;position:sticky;top:calc(var(--safe-top) + 1rem + 40px);z-index:2}
.tabs button{flex:1;padding:.5rem 0;border-radius:2rem;font-size:.9rem;font-weight:700;color:var(--muted);text-align:center}
.tabs button[aria-pressed=true]{background:var(--a);color:#fff}
.filters{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap;margin:.25rem 0 .5rem}
.filters .grow{flex:1}
.section{margin:1.5rem 0 .6rem;display:flex;justify-content:space-between;align-items:baseline;gap:.5rem}
.section h2{font-size:1.25rem}
.group{margin:1.2rem 0 0;font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
.lead{font-size:1.02rem;margin:.6rem 0 0;max-width:62ch}
.intro{margin:0 0 1.25rem;padding:0;background:none;font-size:.95rem;color:var(--muted);max-width:62ch}
.empty{color:var(--muted);text-align:center;padding:3rem 1rem;font-size:.95rem}

.install{position:sticky;top:var(--safe-top);z-index:10;margin:0 0 1rem;padding:.7rem .9rem;background:var(--warn-bg);color:var(--warn);border-radius:.6rem;font-size:.85rem;line-height:1.4}
.install strong{display:block;margin-bottom:.15rem}
.simclock{position:fixed;left:.75rem;right:.75rem;bottom:calc(.6rem + var(--safe-bottom));z-index:15;max-width:28.5rem;margin-inline:auto;padding:.55rem .8rem;border-radius:.7rem;background:var(--bad-bg);color:var(--bad);border:1px solid currentColor;font-size:.8rem;font-weight:700;line-height:1.3;text-align:center;text-decoration:none;box-shadow:0 3px 14px rgba(30,28,24,.18)}
.alert{position:sticky;top:calc(.5rem + var(--safe-top));z-index:9;margin:0 0 .9rem;padding:.75rem .9rem;border-radius:.6rem;font-size:.9rem;font-weight:600;display:flex;gap:.6rem;align-items:flex-start}
.alert.amber{background:var(--warn-bg);color:var(--warn)}
.alert.red{background:var(--bad-bg);color:var(--bad)}
.alert p{margin:0;flex:1}
.alert .act{font-size:.8rem;text-decoration:underline;white-space:nowrap}

/* librería */
.trips{list-style:none;margin:0;padding:0}
.trip{display:grid;grid-template-columns:72px 1fr;gap:.9rem;align-items:center;width:100%;background:var(--card);border:1px solid var(--line);border-radius:1.1rem;padding:.8rem .9rem;margin:0 0 .7rem}
.trip .pic{width:72px;height:72px;border-radius:.9rem;overflow:hidden;background:var(--a-soft)}
.trip .pic img{width:100%;height:100%;object-fit:cover}
.trip h3{margin:0 0 .1rem}
.trip .tag{font-size:.8rem;font-weight:700;color:var(--a-ink);margin-top:.2rem}

/* pantalla del viaje */
.cover{position:relative;margin:calc(-.5rem - var(--safe-top)) -1rem 0;aspect-ratio:4/3;max-width:none;overflow:hidden;background:var(--a-soft)}
.install+.cover{margin-top:0}
.cover img{width:100%;height:100%;object-fit:cover}
.cover .shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.3),rgba(0,0,0,0) 26%,rgba(0,0,0,.02) 42%,rgba(0,0,0,.62))}
.cover .text{position:absolute;left:1rem;right:1rem;bottom:1rem;color:#fff}
.cover h1{font-size:2.3rem;color:#fff;margin:.1rem 0}
.cover .eyebrow,.cover .meta{color:rgba(255,255,255,.88)}
.cover .back{position:absolute;top:calc(.5rem + var(--safe-top));left:.6rem;color:#fff;background:rgba(0,0,0,.35);border-color:rgba(255,255,255,.25);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);min-height:36px}
.today{margin:1rem 0;padding:1rem;background:var(--a-soft);border-radius:1.1rem;display:grid;grid-template-columns:1fr auto;gap:.75rem;align-items:center;width:100%}
.today h3{margin:.15rem 0 .1rem}
.today .go{width:40px;height:40px;border-radius:50%;background:var(--a);color:#fff;display:grid;place-items:center}
.today .go svg{width:16px;height:16px}
.today .num{display:grid;justify-items:center;line-height:1;font-size:.7rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--a-ink);padding:0 .25rem}
.today .num b{font-family:var(--display);font-size:2.4rem;letter-spacing:-.02em;margin-bottom:.15rem}
.stays{list-style:none;margin:0;padding:0}
.hub{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:.5rem;margin:1.1rem 0 0}
.hub a{display:grid;justify-items:center;gap:.3rem;padding:.75rem .3rem .65rem;border-radius:1rem;background:var(--card);border:1px solid var(--line);color:var(--ink);font-weight:700;font-size:.9rem;text-decoration:none}
.hub svg{width:22px;height:22px}
.hub .sym{font-size:1.3rem;line-height:22px;height:22px;font-weight:800}
.stay .hotel{display:flex;gap:.3rem;align-items:flex-start}
.stay .hotel svg{width:14px;height:14px;flex:none;margin-top:.2em}
.stay .pic .none{display:grid;place-items:center;width:100%;height:100%;color:var(--a-ink)}
.stay .pic .none svg{width:26px;height:26px}
.stay{display:grid;grid-template-columns:72px 1fr;gap:.9rem;align-items:center;padding:.6rem 0}
/* El recorte redondo va en la foto, no en la caja: así el número asoma entero por la esquina. */
.stay .pic{width:72px;height:72px;border-radius:1rem;background:var(--a-soft);position:relative}
.stay .pic img{width:100%;height:100%;object-fit:cover;border-radius:1rem}
.stay .n{position:absolute;left:-6px;bottom:-6px;width:24px;height:24px;border-radius:50%;background:var(--a);color:#fff;font-size:.75rem;font-weight:700;display:grid;place-items:center;border:2px solid var(--bg)}
.stay h3{color:var(--a-ink)}
.stay .hotel a{color:inherit;text-decoration-color:var(--line);text-underline-offset:2px}
/*
 * Los días, colgados de una sola línea vertical que recorre todo el viaje (la
 * misma de los trayectos entre etapas): lo pasado va en el color de la zona,
 * hoy lleva un punto grande y lo que viene, la línea gris.
 */
.days{list-style:none;margin:0 0 .3rem;padding:0}
.days li{position:relative;padding-left:81px}
.days li::before{content:"";position:absolute;left:35px;top:0;bottom:0;width:2px;background:var(--line)}
.days li.past::before{background:var(--a)}
.days li.is-today::before{background:linear-gradient(var(--a) 1.05rem,var(--line) 1.05rem)}
.days li::after{content:"";position:absolute;left:31px;top:.72rem;width:10px;height:10px;border-radius:50%;background:var(--bg);border:2px solid var(--line);box-sizing:border-box}
.days li.past::after{background:var(--a);border-color:var(--a)}
.days li.is-today::after{left:28px;top:.6rem;width:16px;height:16px;background:var(--a);border:3px solid var(--bg);box-shadow:0 0 0 2px var(--a)}
.days a{display:grid;grid-template-columns:3.4rem 1fr;gap:.6rem;padding:.45rem 0;text-decoration:none;align-items:baseline}
.days .d{font-size:.78rem;font-weight:700;color:var(--a-ink);text-transform:uppercase;letter-spacing:.04em;line-height:1.3}
.days .t{font-size:.92rem;line-height:1.3}
.days li.past .t,.days li.past .d{color:var(--muted)}
.days li.is-today .t{font-weight:700}
.days .tag{display:inline-block;margin-right:.4rem;padding:.05rem .45rem;border-radius:1rem;background:var(--a);color:#fff;font-size:.68rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;vertical-align:.1em}
.leg{display:flex;align-items:center;padding:.1rem 0 .1rem 81px;position:relative}
.leg::before{content:"";position:absolute;left:35px;top:-.4rem;bottom:-.4rem;border-left:2px dotted var(--line)}
.leg .chip{color:var(--muted);font-weight:500}
.leg svg{width:14px;height:14px}

/* mapa del viaje */
.tripmap{margin:1rem 0 0;background:#DCEBF0;border-radius:1.1rem;overflow:hidden}
.tripmap svg{display:block;width:100%;height:auto}

/* mapa del día */
.daymap{margin:0 0 1.25rem}
.daymap .frame{position:relative;border-radius:1rem;overflow:hidden;border:1px solid var(--line);background:#F4EFE6}
.daymap .frame img,.daymap .frame svg,.mapfull .frame svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.daymap figcaption{display:flex;gap:.5rem;flex-wrap:wrap;margin-top:.5rem}
.pin circle{fill:var(--a);stroke:#fff;stroke-width:3}
.pin text{fill:#fff;font-weight:700;text-anchor:middle;dominant-baseline:central;font-family:var(--ui)}
.here{fill:#1E6FD9;stroke:#fff;stroke-width:4}
.here-halo{fill:#1E6FD9;opacity:.18}
.mapfull{position:fixed;inset:0;z-index:20;background:#F4EFE6;display:flex;flex-direction:column}
.mapfull .scroll{flex:1;overflow:auto;-webkit-overflow-scrolling:touch}
.mapfull .frame{position:relative;width:260vw}
.mapfull .frame img{position:absolute;inset:0;width:100%;height:100%;display:block}
.mapfull .barf{display:flex;gap:.5rem;justify-content:space-between;align-items:center;padding:calc(.5rem + var(--safe-top)) 1rem .5rem;background:var(--bg);border-bottom:1px solid var(--line)}
.mapfull .foot{padding:.5rem 1rem calc(.6rem + var(--safe-bottom));background:var(--bg);border-top:1px solid var(--line);display:flex;gap:.5rem}

/* línea de tiempo del día */
.tl{list-style:none;margin:0;padding:0;position:relative}
.tl::before{content:"";position:absolute;left:calc(3.6rem + 21px);top:14px;bottom:14px;width:2px;background:var(--line)}
.tl li{display:grid;grid-template-columns:3.6rem 44px 1fr;gap:0 .8rem;align-items:start;padding:.55rem 0;position:relative}
.tl li.nowline{display:flex;padding:.2rem 0}
.tl .t{font-weight:700;font-variant-numeric:tabular-nums;line-height:44px;text-align:right}
.tl .t small{display:block;line-height:1.2;font-size:.7rem;color:var(--muted);font-weight:500;margin-top:-.5rem}
.tl .ic{width:44px;height:44px;border-radius:50%;background:var(--card);border:2px solid var(--line);display:grid;place-items:center;position:relative;z-index:1;overflow:hidden;color:var(--muted)}
.tl .ic img{width:100%;height:100%;object-fit:cover}
.tl .ic svg{width:18px;height:18px}
.tl li.key .ic{border-color:var(--a);box-shadow:0 0 0 2px var(--a-soft)}
.tl li.meal .ic{background:var(--a-soft);color:var(--a-ink);border-color:var(--a-soft)}
.tl li.past{opacity:.55}
.tl li.current .ic{box-shadow:0 0 0 4px var(--a-soft);border-color:var(--a)}
.tl .body{padding-top:.55rem;min-width:0}
.tl .name{display:block;font-weight:700;line-height:1.3;text-decoration:none}
.tl .dead{font-size:.85rem;color:var(--a-ink);font-weight:600}
.tl .note{font-size:.85rem;color:var(--muted);margin-top:.15rem}
.tl .note::before{content:none}
.tl .note.warn{color:var(--warn)}
.tl .optional .name{color:var(--muted);font-weight:500}
.tl .optional .name::after{content:" · optional";font-size:.8rem;font-weight:400}
.chips{display:flex;flex-wrap:wrap;gap:.35rem;margin-top:.45rem}
.chips .chip{padding-left:.15rem}
.chips .chip.plain{padding-left:.7rem}
.chips .chip img{margin:0}
.nowline{display:flex;align-items:center;gap:.5rem;color:var(--a-ink);font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.nowline::after{content:"";flex:1;border-top:2px solid var(--a)}

/* sitios del día */
.cards{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:1rem .8rem}
.card{display:block;text-decoration:none;min-width:0;width:100%}
.card .pic{aspect-ratio:4/3;border-radius:.9rem;overflow:hidden;background:var(--a-soft);display:grid;place-items:center;color:var(--a-ink)}
.card .pic img{width:100%;height:100%;object-fit:cover}
.card .pic svg{width:28px;height:28px}
.card .eyebrow{margin-top:.5rem}
.card h3{font-size:.98rem;margin:.1rem 0 0}
.card .line{font-size:.82rem;color:var(--muted);margin-top:.15rem;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.meals{list-style:none;margin:0;padding:0;display:grid;gap:1rem}
.spots{list-style:none;margin:0;padding:0}
.spot{display:grid;grid-template-columns:64px 1fr;gap:.9rem;align-items:center;padding:.5rem 0;border-bottom:1px solid var(--line);width:100%;text-decoration:none}
.spot:last-child{border-bottom:0}
.spot .pic{width:64px;height:64px;border-radius:.9rem;overflow:hidden;background:var(--a-soft);display:grid;place-items:center;color:var(--a-ink);flex:none}
.spot .pic img{width:100%;height:100%;object-fit:cover}
.spot .pic svg{width:24px;height:24px}
.spot .name{font-weight:700;line-height:1.3;margin:.1rem 0;display:block}
.spot .line{font-size:.85rem;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.filters .chip{font-size:.85rem;padding:.35rem .8rem}

/* reservas y paneles */
.panel{background:var(--card);border:1px solid var(--line);border-radius:1.1rem;padding:1rem;margin:.8rem 0}
.panel h3{margin:0 0 .5rem}
.panel p{margin:.35rem 0;font-size:.9rem}
.panel dl{display:grid;grid-template-columns:auto 1fr;gap:.3rem .8rem;margin:.6rem 0 0;font-size:.88rem}
.panel dt{color:var(--muted)}
.panel dd{margin:0;font-variant-numeric:tabular-nums}
.panel a{color:var(--a-ink)}
.panel ul{margin:.4rem 0 0;padding-left:1.1rem;font-size:.88rem}
.panel li{margin:.35rem 0}
.panel .ref{margin:.3rem 0;font-size:1.5rem;font-weight:700;letter-spacing:.04em;font-variant-numeric:tabular-nums;user-select:all;-webkit-user-select:all}
a.panel{display:block;text-decoration:none}
details.panel summary{font-weight:700;cursor:pointer}
details.folded>summary{list-style:none;position:relative;padding-right:1.6rem}
details.folded>summary::-webkit-details-marker{display:none}
details.folded>summary::after{content:"";position:absolute;right:.25rem;top:.3rem;width:.45rem;height:.45rem;border-right:2px solid var(--a-ink);border-bottom:2px solid var(--a-ink);transform:rotate(45deg);transition:transform .15s}
details.folded[open]>summary::after{transform:rotate(225deg);top:.5rem}
details.folded[open]>summary{margin-bottom:.35rem}
.bk{display:grid;grid-template-columns:40px 1fr;gap:.8rem;align-items:start}
.bk .ic{width:40px;height:40px;border-radius:50%;background:var(--a-soft);color:var(--a-ink);display:grid;place-items:center}
.bk .ic svg{width:18px;height:18px}
.btns{display:flex;flex-wrap:wrap;gap:.5rem;margin:.75rem 0}
.pass{text-align:center;padding:.5rem 0 2rem}
.pass h1{margin:.2rem 0 1rem}
.pass .qr{background:#fff;padding:1.25rem;border-radius:1rem;margin:0 auto;width:min(100%,24rem);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.pass .qr img{display:block;width:100%;height:auto;image-rendering:pixelated}
.pass .ref{margin:1rem 0 .2rem;font:700 2rem/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;user-select:all;-webkit-user-select:all}
.pass .btns{justify-content:center;margin-top:1.25rem}
.passport .scan{margin:0 -.25rem}
.passport .scan img{display:block;width:100%;height:auto;border-radius:.6rem;box-shadow:0 1px 3px rgba(0,0,0,.18)}
.passport dl{display:inline-grid;grid-template-columns:auto auto;gap:.15rem .75rem;text-align:left;margin:.5rem 0 0}
.passport dt{color:var(--muted)}
.btn{display:inline-flex;align-items:center;gap:.4rem;padding:.55rem 1rem;border-radius:2rem;background:var(--a);color:#fff;font-weight:700;font-size:.9rem;text-decoration:none}
.btn.ghost{background:var(--card);border:1px solid var(--line);color:var(--ink)}
.btn svg{width:15px;height:15px}
.acts{display:flex;gap:.4rem;margin:.7rem 0 0;flex-wrap:wrap}
.acts button{padding:.35rem .8rem;border:1px solid var(--line);border-radius:2rem;font-size:.8rem;background:var(--bg)}
.acts button[aria-pressed=true]{background:var(--a);color:#fff;border-color:var(--a)}
.verdict{margin:.6rem 0 0;padding:.7rem .85rem;border-radius:.6rem;font-size:.88rem;background:var(--warn-bg);color:var(--warn)}
.verdict.ok{background:var(--good-bg);color:var(--good)}
.verdict.bad{background:var(--bad-bg);color:var(--bad)}

/* página del sitio y del hotel */
.hero{margin:0 -1rem;max-width:none}
.hero img{width:100%;aspect-ratio:4/3;object-fit:cover;background:var(--a-soft)}
.hero figcaption{font-size:.72rem;color:var(--muted);padding:.3rem 1rem 0}
.hero figcaption .credit{font-size:.68rem;display:block}
.place h1{margin-top:.6rem}
.facts{display:grid;grid-template-columns:auto 1fr;gap:.3rem .9rem;margin:1rem 0;font-size:.9rem;padding:.9rem 1rem;background:var(--card);border:1px solid var(--line);border-radius:1.1rem}
.facts dt{color:var(--muted)}
.facts dd{margin:0;font-variant-numeric:tabular-nums}
.facts a{color:var(--a-ink)}
.taxi{margin:1rem 0;padding:1rem 1.1rem;background:var(--a-soft);border-radius:1.1rem}
.taxi .eyebrow{color:var(--a-ink);margin-bottom:.4rem}
.taxi .thai{font-size:1.5rem;line-height:1.45;margin:.1rem 0}
.story{margin:1.5rem 0 .5rem;padding-top:.75rem;border-top:1px solid var(--line)}
.story h3{font-family:inherit;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:var(--a-ink);margin:1.2rem 0 .35rem}
.story p{margin:.5rem 0;font-size:1rem;line-height:1.6;max-width:62ch}
.story ul{margin:.4rem 0;padding-left:1.1rem;font-size:.95rem;line-height:1.55}
.story li{margin:.25rem 0}
.story figure{margin:1.1rem 0}
.story figure img{width:100%;aspect-ratio:16/10;object-fit:cover;object-position:50% 25%;border-radius:1rem;background:var(--a-soft)}
.story figcaption{font-size:.85rem;color:var(--muted);margin-top:.4rem}
.story figcaption .credit{font-size:.68rem;display:block;margin-top:.1rem}
.options{margin:1rem 0 0}

/* cómo llegar, consejos y audioguía */
.route .sum{font-weight:700;font-size:.95rem;margin:.2rem 0 .1rem}
.route ol{margin:.5rem 0 0;padding-left:1.3rem;font-size:.9rem}
.route ol li{margin:.4rem 0;padding-left:.15rem}
.route ol li::marker{font-weight:700;color:var(--a-ink)}
.route .alts{margin-top:.6rem;font-size:.88rem}
.route .alts summary{font-weight:600;color:var(--a-ink);cursor:pointer}
details.route>summary{list-style:none;display:grid;gap:.15rem}
details.route>summary::-webkit-details-marker{display:none}
details.route>summary .sum{font-weight:700;font-size:.95rem}
details.route:not([open])>summary .sum{font-weight:500;color:var(--muted);font-size:.88rem}
.tips{background:var(--a-soft);border-color:transparent}
.tips ul,.audio ul{margin:.3rem 0 0}
.panel .eyebrow{margin:0;display:flex;align-items:center;gap:.35rem}
.panel .eyebrow svg{width:15px;height:15px}
.audio ul{list-style:none;padding:0}
.audio li{margin:.3rem 0}
.track{display:grid;grid-template-columns:36px 1fr auto;gap:.6rem;align-items:center;width:100%;text-align:left;padding:.3rem 0;background:none;border:0;font:inherit;color:inherit;cursor:pointer}
.track .pl{width:36px;height:36px;border-radius:50%;background:var(--a);color:#fff;display:grid;place-items:center}
.track .pl svg{width:16px;height:16px}
.track .tt{font-weight:600;line-height:1.25}
.track .mn{font-size:.78rem;color:var(--muted);white-space:nowrap}
.track.on .tt{color:var(--a-ink)}
.track[disabled]{opacity:.5;cursor:default}
.track[disabled] .pl{background:var(--line);color:var(--muted)}
.fold{margin:.8rem 0}
/* Las secciones plegadas del final de una página: una lista de líneas, cada una se abre en su sitio. */
.sects{margin:1.4rem 0 .5rem;border-bottom:1px solid var(--line)}
.sect{border-top:1px solid var(--line)}
.sect>summary{list-style:none;cursor:pointer;padding:.85rem 1.8rem .85rem 0;position:relative;display:grid;gap:.15rem}
.sect>summary::-webkit-details-marker{display:none}
.sect>summary::after{content:"";position:absolute;right:.35rem;top:1.15rem;width:.5rem;height:.5rem;border-right:2px solid var(--a-ink);border-bottom:2px solid var(--a-ink);transform:rotate(45deg);transition:transform .15s}
.sect[open]>summary::after{transform:rotate(225deg);top:1.35rem}
.sect .st{font-weight:700;font-size:1.05rem;color:var(--a-ink)}
.sect .st .n{font-weight:600;font-size:.8rem;color:var(--muted);margin-left:.2rem}
.sect .sum{font-size:.86rem;color:var(--muted);line-height:1.35}
/* Abierta, el resumen ya está dentro: no se repite. */
.sect[open]>summary .sum{display:none}
.sect-body{padding:0 0 1rem}
.sects.day{margin:0 0 1rem}
/* «Read more»: el párrafo cortado a tres líneas; abierto, entero. */
details.clamp>summary{list-style:none;cursor:pointer;display:block}
details.clamp>summary::-webkit-details-marker{display:none}
details.clamp:not([open]) p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;line-clamp:3;overflow:hidden}
details.clamp .more{display:inline-block;margin-top:.25rem;font-weight:700;font-size:.85rem;color:var(--a-ink)}
details.clamp .more::before{content:"Read more"}
details.clamp[open] .more::before{content:"Show less"}
details.clamp.fits .more{display:none}
details.clamp.fits>summary{cursor:default}
details.clamp>summary .intro{margin:0}
details.clamp:has(.intro){margin:0 0 1.1rem}
.sect-body>ul{margin:0;padding-left:1.1rem;font-size:.9rem}
.sect-body>ul>li{margin:.4rem 0}
.sect-body>ul a{color:var(--a-ink)}
.sect-body .story{margin:0;padding-top:0;border-top:0}
.sect-body .panel:first-child{margin-top:0}
.sect-body>.group:first-child{margin-top:0}
.fold>summary{display:flex;align-items:center;gap:.4rem;font-weight:700;font-size:.9rem;color:var(--a-ink);cursor:pointer;list-style:none;padding:.55rem .9rem;border:1px solid var(--line);border-radius:2rem;width:fit-content}
.fold>summary::-webkit-details-marker{display:none}
.fold>summary svg{width:16px;height:16px}
.tl .how{font-size:.8rem;color:var(--muted);margin-top:.1rem}
.tl .how::before{content:"→ "}
.tl .name:has(.has-audio){display:flex;align-items:center;gap:.4rem}
.has-audio{flex:none;display:grid;color:var(--a-ink)}
.has-audio svg{width:14px;height:14px}
#player{position:fixed;left:0;right:0;bottom:0;z-index:15;background:var(--card);border-top:1px solid var(--line);padding:.5rem .8rem calc(.5rem + var(--safe-bottom));box-shadow:0 -6px 20px rgb(0 0 0/.08)}
#player[hidden]{display:none}
/* El tirón: una burbuja que se llena con el dedo; llena, al soltar se va. */
#pull{position:fixed;top:calc(var(--safe-top) + .7rem);left:50%;width:48px;height:48px;transform:translate(-50%,0) scale(.7);z-index:30;display:grid;place-items:center;border-radius:50%;background:var(--card);color:var(--ink);box-shadow:0 6px 20px rgb(0 0 0/.14);pointer-events:none;transition:background-color .15s,color .15s}
#pull[hidden]{display:none}
#pull svg{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
#pull circle{fill:none;stroke-width:3}
#pull .trk{stroke:var(--line)}
#pull .arc{stroke:var(--a);stroke-linecap:round;stroke-dasharray:100;stroke-dashoffset:100}
#pull .ico{position:relative;display:grid;place-items:center;font-weight:800;font-size:1.15rem;line-height:1}
#pull .ico svg{position:static;width:20px;height:20px;transform:none}
#pull.ready{background:var(--a);color:#fff}
#pull.ready .trk,#pull.ready .arc{stroke:var(--a)}
#nowbtn{position:fixed;right:1rem;bottom:calc(1rem + var(--safe-bottom));z-index:14;width:52px;height:52px;border-radius:50%;border:1px solid color-mix(in srgb,var(--line) 70%,transparent);color:var(--ink);display:grid;place-items:center;padding:0;box-shadow:0 4px 16px rgb(0 0 0/.12);cursor:pointer;background:color-mix(in srgb,var(--bg) 30%,transparent);-webkit-backdrop-filter:blur(6px) saturate(1.3);backdrop-filter:blur(6px) saturate(1.3)}
#nowbtn[hidden]{display:none}
#nowbtn svg{width:24px;height:24px}
body:has(#player:not([hidden])) #nowbtn{bottom:calc(6.5rem + var(--safe-bottom))}
/* Con el aviso del reloj simulado abajo, el botón sube para no quedar tapado. */
body:has(.simclock) #nowbtn{bottom:calc(5rem + var(--safe-bottom))}
.allbook{display:flex;justify-content:center;margin:1.4rem 0 .5rem}
.allbook svg{width:14px;height:14px}
#player .row{display:flex;align-items:center;gap:.5rem;max-width:44rem;margin-inline:auto}
#player .title{flex:1;min-width:0;font-weight:700;font-size:.85rem;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#player .time{display:block;font-weight:500;font-size:.72rem;color:var(--muted);font-variant-numeric:tabular-nums}
#player button{width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:var(--bg);color:var(--ink);display:grid;place-items:center;font:700 .72rem/1 inherit;flex:none;cursor:pointer}
#player button.main{background:var(--ink);color:var(--bg);border-color:var(--ink);width:46px;height:46px}
#player button svg{width:18px;height:18px}
#player input[type=range]{display:block;width:100%;max-width:44rem;margin:0 auto .35rem;accent-color:var(--ink);height:18px}
body.playing{padding-bottom:7.5rem}

/* ajustes */
.panel input{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:.4rem;padding:.2rem .4rem}
/* listas para marcar */
.section .links{display:flex;gap:.35rem;flex-wrap:wrap;justify-content:flex-end}
.lists{list-style:none;margin:1rem 0 0;padding:0}
a.listrow{display:grid;grid-template-columns:1fr auto;gap:.8rem;align-items:center;text-decoration:none;color:inherit;margin:.6rem 0}
.listrow h3{margin:0 0 .15rem}
.listrow .go{color:var(--muted)}
.listrow .go svg{width:16px;height:16px}
.bar-done{display:block;height:5px;margin-top:.55rem;border-radius:3px;background:var(--line);overflow:hidden}
.bar-done i{display:block;height:100%;background:var(--a);border-radius:3px}
.listrow.all .bar-done i{background:var(--good)}
.cl{margin:1.4rem 0 0}
.cl h2{font-size:1.1rem;margin:0 0 .4rem}
.checks{list-style:none;margin:0;padding:0;background:var(--card);border:1px solid var(--line);border-radius:1rem;overflow:hidden}
.checks:empty{display:none}
.checks li{display:flex;align-items:center;border-top:1px solid var(--line)}
.checks li:first-child{border-top:none}
.check{flex:1;display:flex;align-items:flex-start;gap:.75rem;padding:.75rem .9rem;min-height:3rem}
.check .box{flex:none;width:1.45rem;height:1.45rem;margin-top:.05rem;border:2px solid var(--line);border-radius:.4rem;display:grid;place-items:center;color:#fff}
.check .box svg{width:15px;height:15px}
.check[aria-pressed=true] .box{background:var(--a);border-color:var(--a)}
.check .txt{line-height:1.35}
.check small{display:block;margin-top:.15rem;font-size:.8rem;color:var(--muted)}
.checks li.done .txt{color:var(--muted);text-decoration:line-through;text-decoration-color:color-mix(in srgb,var(--muted) 50%,transparent)}
.checks li.done small{text-decoration:none}
.drop{flex:none;width:2.6rem;align-self:stretch;display:grid;place-items:center;color:var(--muted)}
.drop svg{width:15px;height:15px}
.cl-top{display:flex;align-items:center;justify-content:space-between;gap:.6rem}
.cl-top .chip{padding:.4rem .8rem}
/* Las reservas ya pasadas, cuando se piden, salen apagadas. */
.bk-past{opacity:.55}
.cl>.meta{margin:0}
.grip{flex:none;width:2.6rem;align-self:stretch;display:grid;place-items:center;color:var(--muted);opacity:.55;touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none}
.grip svg{width:16px;height:16px}
.checks li.lifted{position:relative;z-index:2;background:var(--card);box-shadow:0 6px 18px rgba(0,0,0,.18);border-radius:.6rem}
.checks.sorting{overflow:visible}
.checks.sorting li{-webkit-user-select:none;user-select:none}
.checks li.leaving{opacity:0;transition:opacity .3s}
.add{display:flex;gap:.5rem;margin:.5rem 0 0}
.add input{flex:1;min-width:0;font:inherit;font-size:1rem;color:inherit;background:var(--card);border:1px dashed var(--line);border-radius:2rem;padding:.5rem .9rem}
.add input:focus{outline:none;border-style:solid;border-color:var(--a)}
.add .btn{padding:.5rem .9rem}
/* conversor de moneda */
.conv{display:grid;gap:.6rem;margin:1rem 0 0}
.conv label{display:flex;align-items:center;gap:.7rem;background:var(--card);border:1px solid var(--line);border-radius:1rem;padding:.7rem 1rem}
.conv label:focus-within{border-color:var(--a)}
.conv .sym{flex:none;width:1.7rem;text-align:center;font-size:1.5rem;font-weight:700;color:var(--a-ink)}
.conv input{flex:1;width:0;min-width:0;font:inherit;font-size:1.9rem;font-weight:700;line-height:1.2;color:inherit;background:none;border:none;padding:0;font-variant-numeric:tabular-nums}
.conv input:focus{outline:none}
.conv input:disabled{opacity:.4}
.conv .code{flex:none;font-size:.75rem;font-weight:700;letter-spacing:.06em;color:var(--muted)}
.rateline{display:flex;align-items:center;justify-content:space-between;gap:.7rem;margin:.8rem .2rem 0}
.rateline b{display:block;font-variant-numeric:tabular-nums}
.rateline .chip{flex:none;padding:.4rem .8rem}
.conv~h2{margin:1.6rem 0 0;font-size:1.1rem}
.glance{list-style:none;margin:.5rem 0 0;padding:0;background:var(--card);border:1px solid var(--line);border-radius:1rem;overflow:hidden}
.glance li{display:flex;justify-content:space-between;padding:.6rem 1rem;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
.glance li:first-child{border-top:none}
.glance li span:first-child{font-weight:700}
.glance li span:last-child{color:var(--muted)}
.addspend{display:flex;justify-content:center;width:100%;margin:.6rem 0 0;padding:.8rem 1rem;font-size:1rem}
.addspend:disabled{opacity:.35}
.spend-day{display:flex;justify-content:space-between;gap:.6rem;margin:1rem .2rem .35rem;font-size:.85rem;font-variant-numeric:tabular-nums}
.spend-day span:last-child{font-weight:400;color:var(--muted)}
.glance.spent li{padding:0}
.glance.spent li span{font-weight:400}
.glance.spent .w{flex:1;min-width:0}
.glance.spent .w b,.glance.spent .a b{display:block;font-weight:700;color:var(--ink)}
.glance.spent .a{text-align:right}
.glance.spent small{display:block;font-size:.78rem;color:var(--muted)}
dialog.spend{border:none;border-radius:1.2rem;padding:1.2rem;margin:calc(var(--safe-top) + 4rem) auto auto;width:min(22rem,calc(100% - 2rem));box-sizing:border-box;background:var(--card);color:var(--ink);box-shadow:0 12px 40px rgba(30,28,24,.3)}
dialog.spend::backdrop{background:rgba(30,28,24,.4)}
dialog.spend .amt{margin:.2rem 0 .9rem;font-size:1.6rem;font-weight:700;font-variant-numeric:tabular-nums}
dialog.spend .amt small{font-size:1rem;font-weight:500;color:var(--muted)}
dialog.spend input{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:1rem;color:inherit;padding:.65rem .85rem;border:1px solid var(--line);border-radius:.8rem;background:var(--bg)}
dialog.spend input:focus{outline:none;border-color:var(--a)}
dialog.spend .btns{justify-content:flex-end;margin:1rem 0 0}
dialog.spend .fld{display:block;margin:.6rem 0 0}
dialog.spend .fld>span:first-child{display:block;font-size:.78rem;font-weight:700;color:var(--muted);margin:0 0 .25rem .2rem}
dialog.spend .fld[hidden],dialog.spend .amt[hidden],dialog.spend .del[hidden]{display:none}
dialog.spend .fld .in{display:flex;align-items:center;gap:.5rem}
dialog.spend .fld .code{font-size:.85rem;font-weight:700;color:var(--muted)}
dialog.spend input[type=date]{-webkit-appearance:none;appearance:none;min-height:2.75rem;text-align:left}
dialog.spend .btns .grow{flex:1}
dialog.spend .del{color:#b3261e}
.hidespend{margin:.2rem 0 .3rem}
.glance.spent li>button{display:flex;align-items:center;gap:.6rem;width:100%;padding:.6rem 1rem}
.dayhead{display:flex;align-items:flex-start;gap:.6rem}
.dayhead h1{flex:1;min-width:0}
.jot{flex:none;width:44px;height:44px;margin-top:.15rem;border-radius:50%;display:grid;place-items:center;background:var(--a);color:#fff;box-shadow:0 2px 8px rgb(0 0 0/.12)}
.jot svg{width:20px;height:20px}
dialog.note textarea{display:block;width:100%;box-sizing:border-box;font:inherit;font-size:1rem;line-height:1.4;color:inherit;padding:.65rem .85rem;border:1px solid var(--line);border-radius:.8rem;background:var(--bg);resize:vertical}
dialog.note textarea:focus{outline:none;border-color:var(--a)}
.sect-body>ul.jnotes{list-style:none;margin:0;padding:0;font-size:inherit}
.sect-body>ul.jnotes>li{margin:0;border-bottom:1px solid var(--line)}
.jnotes button{display:grid;gap:.15rem;width:100%;text-align:left;padding:.6rem 0}
.jnotes .at{font-size:.78rem;font-weight:700;color:var(--a-ink)}
.jnotes .txt{font-size:.95rem;line-height:1.4;white-space:pre-wrap}
.journal .backup{margin-top:.9rem}
.journal .backup .meta{margin-bottom:.5rem}
@media (prefers-reduced-motion:no-preference){.screen{animation:in .18s ease-out}@keyframes in{from{opacity:.4;transform:translateY(4px)}}}
button:focus-visible,a:focus-visible{outline:2px solid var(--a);outline-offset:2px}
`;

/** Todo junto, para `web/app.css`. */
export const FULL_STYLE = TOKENS + DAY_STYLE + APP_STYLE;

/** Sólo lo que necesita el HTML exportado, que viaja suelto. */
export const STATIC_STYLE = TOKENS + DAY_STYLE;
