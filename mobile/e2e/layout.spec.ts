import { expect, Page, test } from '@playwright/test';
import { login } from './helpers';

/**
 * Layout-Wächter (README, Abschnitt 12 „Tests“): jede Hauptansicht je Rolle, auf Desktop (Projekt
 * „desktop“, 1280 px), schmalem Desktop (1000 px) und Handy (Projekt „phone“). Schlägt fehl, wenn etwas
 * waagrecht aus dem Fenster ragt oder Text von einem Container abgeschnitten wird (ohne „…“).
 * Anlass: HG, 14.12.2026 („Passwort zurücksetzen“ in Konten rechts abgeschnitten).
 */
async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = new Set<string>();
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.position === 'fixed' || st.opacity === '0') continue;
      // Waagrechte Laufleisten (z. B. Chip-Reihen) dürfen über den Rand scrollen.
      if (el.closest('[data-scroll-x]')) continue;
      const text = (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40);
      if (r.right > vw + 1 && r.left < vw) bad.add(`ragt ${Math.round(r.right - vw)} px aus dem Fenster: ${el.tagName} „${text}“`);
      if (el.children.length > 0 || !text) continue;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ps = getComputedStyle(p);
        if (ps.overflowX !== 'hidden' && ps.overflow !== 'hidden') continue;
        const pr = p.getBoundingClientRect();
        const ellipsis = st.textOverflow === 'ellipsis' || st.webkitLineClamp !== 'none';
        if (pr.width > 0 && r.right > pr.right + 2 && !ellipsis) bad.add(`abgeschnitten (${Math.round(r.right - pr.right)} px): „${text}“`);
        break;
      }
    }
    return [...bad];
  });
}

async function check(page: Page, path: string) {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  expect(await layoutProblems(page), `Layout von ${path}`).toEqual([]);
}

/** Erster Kurs aus der Kursliste: Kurskarten sind echte Links (README, Abschnitt 3 „Adressen“). */
async function firstCourse(page: Page) {
  await page.goto('/kurse');
  await page.waitForLoadState('networkidle');
  return page.evaluate(() => Array.from(document.querySelectorAll('a[href]')).map((a) => a.getAttribute('href') ?? '').find((h) => /^\/kurse\/(?:[a-z0-9-]+-)?[0-9a-f]{8}-[0-9a-f-]{27}$/.test(h)));
}

const roles = {
  schueler: ['/kurse', '/kurse?ansicht=weitere', '/kurse/beitreten', '/profil'],
  lehrer: ['/kurse', '/kurse?ansicht=kreis', '/kurse/neu', '/verwaltung/kreise', '/profil'],
  admin: ['/kurse', '/kurse?ansicht=leite', '/verwaltung/kreise', '/verwaltung/konten', '/verwaltung/fehlerprotokoll'],
} as const;

for (const narrow of [false, true]) {
  test.describe(narrow ? 'schmaler Desktop' : 'Standardgröße', () => {
    if (narrow) test.use({ viewport: { width: 1000, height: 800 } });
    for (const [role, paths] of Object.entries(roles)) {
      test(`Layout ${role}`, async ({ page }, info) => {
        test.skip(narrow && info.project.name === 'phone', 'Schmaler Desktop nur im Desktop-Projekt');
        await login(page, role as keyof typeof roles);
        for (const path of paths) await check(page, path);
        const course = await firstCourse(page);
        if (course) {
          await check(page, course);
          await check(page, `${course}/teilnehmende`);
        }
      });
    }
  });
}
