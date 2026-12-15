import { expect, test } from '@playwright/test';
import { login, logout, tap, unique } from './helpers';

test('Lehrkraft legt einen Kurs an, Schüler·in tritt mit dem Kursschlüssel bei', async ({ page }) => {
  const title = unique('Fiqh der Reinheit');

  await login(page, 'lehrer');
  await tap(page, 'Neuer Kurs');
  await page.getByLabel('Kurstitel').fill(title);
  await page.getByLabel('Beschreibung').fill('Wudu, Ghusl und Tayammum');
  await tap(page, 'Kurs anlegen');
  await expect(page.getByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeVisible();

  await tap(page, 'Veröffentlichen');
  await expect(page.getByText('Kurs veröffentlichen?')).toBeVisible();
  await tap(page, 'Veröffentlichen');
  await expect(page.getByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeHidden();

  await page.getByRole('tab', { name: /^Teilnehmende/ }).click();
  await tap(page, 'Kursschlüssel erstellen');
  const keyLabel = await page.getByLabel(/^Kursschlüssel [A-Z0-9 ]+$/).first().getAttribute('aria-label');
  const key = keyLabel!.replace('Kursschlüssel ', '').replaceAll(' ', '');
  expect(key).toMatch(/^[A-Z2-9]{8}$/);
  await logout(page);

  await login(page, 'schueler');
  await expect(page.getByRole('tab', { name: 'Verwaltung' })).toHaveCount(0);
  await tap(page, 'Kurs beitreten');
  await page.getByLabel('Kursschlüssel').fill(key.toLowerCase());
  await tap(page, 'Beitreten');
  await expect(page.getByText(title).filter({ visible: true }).first()).toBeVisible();
});

test('Falsche Anmeldedaten zeigen eine verständliche Meldung', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Benutzername').fill('lehrer');
  await page.getByLabel('Passwort', { exact: true }).fill('falsch-falsch');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText(/Benutzername oder Passwort/)).toBeVisible();
});
