/**
 * Junta los guiones de una audioguía en un EPUB, un capítulo por archivo.
 *
 *   npm run audiobook -- <carpeta> <salida.epub> "<título>"
 *
 * La carpeta tiene un `.txt` por capítulo, sólo con lo que dice la voz; se
 * ordenan por nombre. La primera línea de cada archivo es el título del
 * capítulo; el resto, párrafos separados por una línea en blanco. El libro es
 * sólo texto: está pensado para pasarlo a voz capítulo a capítulo, y cualquier
 * cosa que no sea para leer en alto (un `README.txt`) se queda fuera.
 *
 * Si en la carpeta hay un `cover.jpg`, pasa a ser la portada del libro.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createZip, type ZipEntry } from '../src/export/zip.ts';
import { esc } from '../src/render/day.ts';

const [folder, output, title = 'Audio guide'] = process.argv.slice(2);
if (!folder || !output) {
  console.error('Uso: npm run audiobook -- <carpeta> <salida.epub> "<título>"');
  process.exit(2);
}

const names = readdirSync(folder)
  .filter((n) => n.endsWith('.txt') && !/^readme/i.test(n))
  .sort();
if (!names.length) {
  console.error(`No hay capítulos (.txt) en ${folder}`);
  process.exit(1);
}

const text = (s: string) => new TextEncoder().encode(s);
const page = (heading: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">
<head><meta charset="utf-8"/><title>${esc(heading)}</title></head>
<body>
${body}
</body>
</html>`;

let words = 0;
const chapters = names.map((name, i) => {
  const [first, ...rest] = readFileSync(join(folder, name), 'utf8').trim().split(/\n\s*\n/);
  const heading = first.replace(/\s+/g, ' ').trim();
  const paragraphs = rest.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
  words += paragraphs.join(' ').split(' ').length;
  return {
    id: `ch${String(i + 1).padStart(3, '0')}`,
    heading,
    // Un párrafo que es solo «---» abre página nueva dentro del capítulo (un anexo que se
    // puede saltar); el párrafo que le sigue hace de título de esa página.
    html: page(heading, `<h1>${esc(heading)}</h1>\n${paragraphs
      .map((p, i) =>
        p === '---'
          ? ''
          : paragraphs[i - 1] === '---'
            ? `<h2 style="page-break-before: always; break-before: page">${esc(p)}</h2>`
            : `<p>${esc(p)}</p>`,
      )
      .join('\n')}`),
  };
});

// Portada opcional: la imagen para la estantería del lector y una primera página que la enseña.
const coverPath = join(folder, 'cover.jpg');
const cover = existsSync(coverPath) ? new Uint8Array(readFileSync(coverPath)) : null;
const coverPage = page(
  'Cover',
  `<div style="text-align: center; margin: 0; padding: 0"><img src="cover.jpg" alt="${esc(title)}" style="max-width: 100%; max-height: 100%"/></div>`,
);

const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
  <dc:identifier id="id">audio-guide-${esc(id)}</dc:identifier>
  <dc:title>${esc(title)}</dc:title>
  <dc:language>en</dc:language>
  <dc:creator>Trip Guide</dc:creator>
  ${cover ? '<meta name="cover" content="cover-image"/>' : ''}
  <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
</metadata>
<manifest>
  <item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
  <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
  ${cover ? '<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>\n  <item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>' : ''}
  ${chapters.map((c) => `<item id="${c.id}" href="${c.id}.xhtml" media-type="application/xhtml+xml"/>`).join('\n  ')}
</manifest>
<spine toc="ncx">
  ${cover ? '<itemref idref="cover"/>' : ''}
  ${chapters.map((c) => `<itemref idref="${c.id}"/>`).join('\n  ')}
</spine>
</package>`;

// El índice va fuera del orden de lectura: así no se convierte en una pista de audio.
const nav = page(
  'Contents',
  `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${chapters
    .map((c) => `<li><a href="${c.id}.xhtml">${esc(c.heading)}</a></li>`)
    .join('')}</ol></nav>`,
);

// Índice antiguo (NCX): hay programas que sólo sacan los capítulos de aquí.
const ncx = `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
<head><meta name="dtb:uid" content="audio-guide-${esc(id)}"/></head>
<docTitle><text>${esc(title)}</text></docTitle>
<navMap>
${chapters
  .map(
    (c, i) =>
      `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(c.heading)}</text></navLabel><content src="${c.id}.xhtml"/></navPoint>`,
  )
  .join('\n')}
</navMap>
</ncx>`;

const container = `<?xml version="1.0"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`;

const entries: ZipEntry[] = [
  { path: 'mimetype', data: text('application/epub+zip') },
  { path: 'META-INF/container.xml', data: text(container) },
  { path: 'OEBPS/content.opf', data: text(opf) },
  { path: 'OEBPS/nav.xhtml', data: text(nav) },
  { path: 'OEBPS/toc.ncx', data: text(ncx) },
  ...(cover
    ? [
        { path: 'OEBPS/cover.jpg', data: cover },
        { path: 'OEBPS/cover.xhtml', data: text(coverPage) },
      ]
    : []),
  ...chapters.map((c) => ({ path: `OEBPS/${c.id}.xhtml`, data: text(c.html) })),
];

writeFileSync(output, createZip(entries));
console.log(`Audioguía escrita en ${output}: ${chapters.length} capítulos, ${words} palabras, unos ${Math.round(words / 150)} minutos`);
