// Kopiert pdf.js (Mozilla, Apache-2.0) nach public/pdfjs, damit die Web-App PDFs seitenweise anzeigen kann
// (README, Abschnitt 5 „Material“). pdf.js wird zur Laufzeit als Modul geladen, nicht von Metro gebündelt.
// Läuft nach npm install/ci (postinstall); public/pdfjs ist nicht eingecheckt.
import { copyFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'pdfjs-dist', 'build');
const out = join(root, 'public', 'pdfjs');
if (!existsSync(join(src, 'pdf.min.mjs'))) {
  console.warn('pdfjs-dist fehlt, PDF-Vorschau im Web nicht verfügbar');
  process.exit(0);
}
mkdirSync(out, { recursive: true });
// Endung .js: jeder Server liefert sie als JavaScript aus (Modul-Skripte verlangen den richtigen MIME-Typ).
for (const f of ['pdf.min', 'pdf.worker.min']) copyFileSync(join(src, `${f}.mjs`), join(out, `${f}.js`));
// Kleines Lademodul: legt pdf.js unter window.__dmzPdfjs ab und meldet sich per Ereignis.
writeFileSync(
  join(out, 'loader.js'),
  "import * as pdfjs from './pdf.min.js';\nwindow.__dmzPdfjs = pdfjs;\nwindow.dispatchEvent(new Event('dmz-pdfjs'));\n",
);
console.log('pdf.js nach public/pdfjs kopiert');
