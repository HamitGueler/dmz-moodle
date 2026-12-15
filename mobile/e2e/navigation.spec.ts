import { expect, Page, test } from '@playwright/test';
import { login, tap } from './helpers';

const COURSE_URL = /\/kurse\/[a-z0-9-]+-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function courseLinks(page: Page) {
  await page.goto('/kurse');
  await page.waitForLoadState('networkidle');
  return page.evaluate(() =>
    Array.from(new Set(Array.from(document.querySelectorAll('main a[href^="/kurse/"], a[href^="/kurse/"]')).map((a) => a.getAttribute('href') ?? ''))).filter((h) => /-[0-9a-f]{8}-[0-9a-f-]{27}$/.test(h)),
  );
}

test('Kursadresse mit Name und ID: Direktaufruf, Neuladen und reine ID', async ({ page }) => {
  await login(page, 'lehrer');
  const [first] = await courseLinks(page);
  expect(first, 'Kurslink mit Name und ID').toMatch(COURSE_URL);

  // Direkt aufrufen und neu laden öffnet denselben Kurs.
  await page.goto(first!);
  const title = page.getByRole('heading', { level: 1 }).or(page.getByRole('heading')).first();
  await expect(title).toBeVisible();
  const name = await title.textContent();
  await page.reload();
  await expect(page.getByRole('heading', { name: name! }).first()).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(first);

  // Nur die ID (oder ein alter Name) führt zum Kurs; die Adresse bekommt den aktuellen Namen.
  const id = first!.slice(-36);
  await page.goto(`/kurse/${id}`);
  await expect(page.getByRole('heading', { name: name! }).first()).toBeVisible();
  await expect.poll(() => new URL(page.url()).pathname).toBe(first);
  await page.goto(`/kurse/alter-name-${id}/teilnehmende`);
  await expect.poll(() => new URL(page.url()).pathname).toBe(`${first}/teilnehmende`);
});

test('Zurück-Pfeil führt zur Kursübersicht, nicht durch besuchte Kurse', async ({ page }) => {
  await login(page, 'lehrer');
  const links = await courseLinks(page);
  expect(links.length).toBeGreaterThan(1);
  await page.locator(`a[href="${links[0]}"]`).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(COURSE_URL);
  // Zweiten Kurs über die Brotkrume „Kurse“ bzw. die Liste öffnen, dann noch einen dritten Weg: Direktlink im selben Stapel.
  await tap(page, 'Zurück');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/kurse');
  await page.locator(`a[href="${links[1]}"]`).filter({ visible: true }).first().click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(links[1]);
  await tap(page, 'Zurück');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/kurse');
});

test('Seitenleiste: Gruppen klappen auf und zu, die Gruppe des offenen Kurses ist offen', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'Seitenleiste gibt es nur ab 900 px');
  await login(page, 'lehrer');
  const links = await courseLinks(page);
  expect(links.length).toBeGreaterThan(1);
  const leite = page.getByRole('button', { name: /^Ich leite, \d+ Kurse, aufklappen$/ });
  await expect(leite).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Mein Kreis|Kreis: .+), \d+ Kurse/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Weitere Kurse, \d+ Kurse/ })).toBeVisible();
  const nav = page.getByLabel('Meine Kurse');
  await expect(nav.locator(`a[href="${links[0]}"]`)).toHaveCount(0);
  await leite.click();
  await expect(nav.locator(`a[href="${links[0]}"]`)).toBeVisible();

  // Zwei Kurse nacheinander über die Seitenleiste, danach Zurück: wieder die Übersicht.
  await nav.locator(`a[href="${links[0]}"]`).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(links[0]);
  await nav.locator(`a[href="${links[1]}"]`).click();
  await expect.poll(() => new URL(page.url()).pathname).toBe(links[1]);
  await tap(page, 'Zurück');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/kurse');
  await page.getByRole('button', { name: /^Ich leite, \d+ Kurse, einklappen$/ }).click();
  await expect(nav.locator(`a[href="${links[0]}"]`)).toHaveCount(0);

  // Direkt in einen Kurs: seine Gruppe ist von selbst offen und der Kurs markiert.
  await page.goto(links[1]!);
  await expect(nav.locator(`a[href="${links[1]}"]`)).toHaveAttribute('aria-current', 'page');
});

test('Lehrkraft hat die Reiter Ich leite, Mein Kreis und Weitere Kurse; Kacheln/Liste bleibt gespeichert', async ({ page }) => {
  await login(page, 'lehrer');
  await page.goto('/kurse');
  for (const name of [/^Ich leite \(\d+\)$/, /^Mein Kreis \(\d+\)$/, /^Weitere Kurse \(\d+\)$/]) await expect(page.getByRole('tab', { name })).toBeVisible();
  await page.getByRole('radio', { name: 'Als Liste anzeigen' }).click();
  await expect(page.getByRole('radio', { name: 'Als Liste anzeigen' })).toBeChecked();
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Als Liste anzeigen' })).toBeChecked();
  await page.getByRole('radio', { name: 'Als Kacheln anzeigen' }).click();
  // Alte Startadresse führt auf die Übersicht.
  await page.goto('/');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/kurse');
});
