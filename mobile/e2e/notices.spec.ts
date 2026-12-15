import { expect, test } from '@playwright/test';
import { login, logout, tap, unique } from './helpers';

const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

test('Lehrkraft schreibt einen Hinweis mit Termin, Schüler·in sieht ihn in der Übersicht', async ({ page }) => {
  const title = unique('Hinweiskurs');
  const notice = unique('Mushaf mitbringen');

  await login(page, 'lehrer');
  await tap(page, 'Neuer Kurs');
  await page.getByLabel('Kurstitel').fill(title);
  await tap(page, 'Kurs anlegen');
  await tap(page, 'Veröffentlichen');
  await tap(page, 'Veröffentlichen');
  await expect(page.getByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeHidden();

  await tap(page, 'Hinweis hinzufügen');
  await page.getByLabel('Titel', { exact: true }).fill(notice);
  await page.getByLabel('Text (optional)').fill('Bitte den eigenen Mushaf mitbringen.');
  await page.getByRole('switch', { name: 'Mit Termin oder Frist' }).click();
  await page.getByLabel('Datum', { exact: true }).fill(inDays(2));
  await page.getByLabel('Uhrzeit').fill('18:00');
  await tap(page, 'Hinweis veröffentlichen');
  await expect(page.getByText(notice).filter({ visible: true })).toBeVisible();

  await page.getByRole('tab', { name: /^Teilnehmende/ }).click();
  await tap(page, 'Kursschlüssel erstellen');
  const keyLabel = await page.getByLabel(/^Kursschlüssel [A-Z0-9 ]+$/).first().getAttribute('aria-label');
  const key = keyLabel!.replace('Kursschlüssel ', '').replaceAll(' ', '');
  await logout(page);

  await login(page, 'schueler');
  await tap(page, 'Kurs beitreten');
  await page.getByLabel('Kursschlüssel').fill(key);
  await tap(page, 'Beitreten');
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();

  await page.goto('/kurse');
  await expect(page.getByRole('heading', { name: 'Hinweise und Fristen' })).toBeVisible();
  const item = page.getByRole('link', { name: `${notice}, ${title}` });
  await expect(item).toContainText(`Termin: ${inDays(2)}, 18:00`);
  await item.click();
  await expect(page).toHaveURL(/\/kurse\/hinweiskurs-/);
});
