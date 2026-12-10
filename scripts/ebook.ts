/**
 * Genera el libro de lectura del viaje en EPUB, para un lector de tinta: los
 * textos largos de cada sitio, por tramos del viaje, con sus fotos.
 *
 *   npm run ebook -- <viaje.trip.json> <salida.epub>
 *
 * Las fotos se pasan a JPEG (ver `jpeg.ts`), así que sólo funciona en un Mac.
 */

import { readFileSync, writeFileSync } from 'node:fs';

import type { Photo, TripFile } from '../src/model/types.ts';
import { validateFile } from '../src/validate/validate.ts';
import { readerChapters, READER_CSS } from '../src/render/book.ts';
import { createZip, type ZipEntry } from '../src/export/zip.ts';
import { esc, pick } from '../src/render/day.ts';
import { toJpeg, cleanUp } from './jpeg.ts';

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Uso: npm run ebook -- <viaje.trip.json> <salida.epub>');
  process.exit(2);
}

const raw = JSON.parse(readFileSync(input, 'utf8'));
const result = validateFile(raw);
if (result.errors > 0) {
  console.error(result.report);
  process.exit(1);
}

const trip = raw as TripFile;
const plan = trip.payload;
const lang = plan.primaryLanguage;
const title = pick(plan.title, lang) ?? 'Trip';
const text = (s: string) => new TextEncoder().encode(s);

/* Fotos: cada foto distinta se convierte una vez y se guarda como archivo. */
const images = new Map<string, { path: string; data: Uint8Array }>();

function imageFor(photo: Photo): string | null {
  const known = images.get(photo.src);
  if (known) return known.path;
  const data = toJpeg(photo.src);
  if (!data) return null;
  const path = `images/img-${String(images.size + 1).padStart(3, '0')}.jpg`;
  images.set(photo.src, { path, data });
  return path;
}

const chapters = readerChapters(plan, imageFor, lang);

const page = (heading: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${esc(lang)}" lang="${esc(lang)}">
<head><meta charset="utf-8"/><title>${esc(heading)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>`;

const dates = `${plan.startDate} to ${plan.endDate}`;
const titlePage = page(
  title,
  `<h1>${esc(title)}</h1><p>A reader for the trip: the stories behind the places, in the order we visit them.</p><p class="eyebrow">${esc(
    dates,
  )} · trip file version ${trip.version}</p>`,
);

const nav = page(
  'Contents',
  `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${chapters
    .map((c, i) => `<li><a href="ch${String(i + 1).padStart(2, '0')}.xhtml">${esc(c.title)}</a></li>`)
    .join('')}</ol></nav>`,
);

const files = chapters.map((c, i) => ({ id: `ch${String(i + 1).padStart(2, '0')}`, html: page(c.title, c.body) }));
const cover = [...images.values()][0];

const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:identifier id="id">trip-reader-${esc(trip.tripId)}-v${trip.version}</dc:identifier>
  <dc:title>${esc(title)}: the reader</dc:title>
  <dc:language>${esc(lang)}</dc:language>
  <dc:creator>Trip Guide</dc:creator>
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
  ${cover ? '<meta name="cover" content="cover-image"/>' : ''}
</metadata>
<manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="css" href="style.css" media-type="text/css"/>
  <item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
  ${files.map((f) => `<item id="${f.id}" href="${f.id}.xhtml" media-type="application/xhtml+xml"/>`).join('\n  ')}
  ${[...images.values()]
    .map(
      (im, i) =>
        `<item id="${im === cover ? 'cover-image' : `im${i}`}" href="${im.path}" media-type="image/jpeg"${
          im === cover ? ' properties="cover-image"' : ''
        }/>`,
    )
    .join('\n  ')}
</manifest>
<spine>
  <itemref idref="title"/>
  <itemref idref="nav"/>
  ${files.map((f) => `<itemref idref="${f.id}"/>`).join('\n  ')}
</spine>
</package>`;

const container = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

// El `mimetype` tiene que ir el primero y sin comprimir; `createZip` no comprime nada.
const entries: ZipEntry[] = [
  { path: 'mimetype', data: text('application/epub+zip') },
  { path: 'META-INF/container.xml', data: text(container) },
  { path: 'OEBPS/content.opf', data: text(opf) },
  { path: 'OEBPS/nav.xhtml', data: text(nav) },
  { path: 'OEBPS/style.css', data: text(READER_CSS) },
  { path: 'OEBPS/title.xhtml', data: text(titlePage) },
  ...files.map((f) => ({ path: `OEBPS/${f.id}.xhtml`, data: text(f.html) })),
  ...[...images.values()].map((im) => ({ path: `OEBPS/${im.path}`, data: im.data })),
];

writeFileSync(output, createZip(entries));
cleanUp();
console.log(`Libro escrito en ${output}: ${chapters.length} capítulos, ${images.size} fotos`);
