// Bereitet einen Web-Export (npx expo export -p web) für ein privates Claude-Artifact vor
// (README, Abschnitt 11 „Web-Ansicht“): relative Pfade, Ordner ohne Unterstrich am Anfang
// (_expo ist dort reserviert) und Start unter „/“ bzw. der zuletzt geöffneten Adresse des Tabs, weil
// Expo Router den Pfad als Route liest.
// Aufruf: node scripts/web-artifact.mjs <exportordner>
import { readFileSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
if (!dir || !existsSync(join(dir, 'index.html'))) {
  console.error('Aufruf: node scripts/web-artifact.mjs <exportordner mit index.html>');
  process.exit(1);
}
if (existsSync(join(dir, '_expo'))) renameSync(join(dir, '_expo'), join(dir, 'expo'));
rmSync(join(dir, 'metadata.json'), { force: true });

const file = join(dir, 'index.html');
let html = readFileSync(file, 'utf8');
html = html
  .replace('<html lang="en">', '<html lang="de">')
  .replaceAll('"/_expo/', '"./expo/')
  .replaceAll('href="/favicon', 'href="./favicon')
  .replace(
    /<title>[^<]*<\/title>/,
    '<title>DMZ Moodle</title><meta name="claude:search" content="Web-Vorschau der Lernplattform DMZ Moodle des Deutschen Muslimischen Zentrums. Anmelden mit Testkonten, Kurse ansehen, anlegen und beitreten, Teilnehmende und Kursschlüssel verwalten. Marineblau und Beige, Seitenleiste am Laptop, Tabs am Handy.">',
  );
// Nach den Skript-Tags: deren relative Adressen sind dann schon aufgelöst.
html = html.replace(
  '</body>',
  // Zuletzt geöffnete Adresse dieses Tabs wiederherstellen (die App merkt sie sich in der Vorschau), sonst „/“.
  "<script>try{var p=sessionStorage.getItem('dmz-moodle.pfad');history.replaceState(null,'',p&&/^\\/[^/]/.test(p)?p:'/')}catch(e){}</script></body>",
);
if (html.includes('"/_expo/')) {
  console.error('absolute Pfade übrig');
  process.exit(1);
}
writeFileSync(file, html);
console.log(`Artifact-Ordner bereit: ${dir}`);
