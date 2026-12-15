/**
 * Erzeugt alle Logo-Bilder aus src/brand/logo.ts (README, Abschnitt 3 „Logo“):
 *   assets/icon.png            1024 × 1024, App-Icon (iOS, Android alt), marineblau
 *   assets/adaptive-icon.png   1024 × 1024, Android-Vordergrund, transparent, sichere Zone
 *   assets/splash-icon.png      600 ×  600, Startbildschirm (auf Marineblau)
 *   assets/favicon.png          196 ×  196, Browser-Tab und Lesezeichen
 *   assets/logo.svg            Vektor für Web und Druck
 * Aufruf: npm run icons (nutzt Node mit Type-Stripping und den vorinstallierten Playwright-Browser).
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { logoSvg } from '../src/brand/logo.ts';

const targets: { file: string; size: number; svg: string }[] = [
  { file: 'assets/icon.png', size: 1024, svg: logoSvg({ background: true }) },
  { file: 'assets/adaptive-icon.png', size: 1024, svg: logoSvg({ background: false, scale: 0.72 }) },
  { file: 'assets/splash-icon.png', size: 600, svg: logoSvg({ background: false }) },
  { file: 'assets/favicon.png', size: 196, svg: logoSvg({ background: true, rounded: true }) },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const t of targets) {
  await page.setViewportSize({ width: t.size, height: t.size });
  const html = `<html><body style="margin:0;background:transparent">${t.svg.replace('width="1024" height="1024"', `width="${t.size}" height="${t.size}"`)}</body></html>`;
  await page.setContent(html);
  await page.screenshot({ path: t.file, omitBackground: true, clip: { x: 0, y: 0, width: t.size, height: t.size } });
  console.log('erzeugt', t.file);
}
writeFileSync('assets/logo.svg', logoSvg({ background: true, rounded: true }));
await browser.close();
