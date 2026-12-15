import { expect, Page } from '@playwright/test';

/** Kennwort der Demokonten im Development-Backend (appsettings.Development.json, keine echten Daten). */
export const DEMO_PASSWORD = 'dmz-moodle-demo';

/** Eindeutiger Name je Testlauf, damit Läufe auf derselben Datenbank sich nicht stören. */
export const unique = (label: string) => `${label} ${Date.now().toString(36)}`;

export async function login(page: Page, username: 'admin' | 'lehrer' | 'schueler') {
  await page.goto('/');
  await expect(page.getByText('Willkommen zurück')).toBeVisible();
  await page.getByLabel('Benutzername').fill(username);
  await page.getByLabel('Passwort', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText(/^(Guten Morgen|Hallo|Guten Abend), /)).toBeVisible();
}

/** Sichtbaren Knopf drücken; Dialoge liegen über der Seite, darum der letzte passende. */
export async function tap(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last().click();
}

export async function openTab(page: Page, name: 'Start' | 'Kurse' | 'Verwaltung' | 'Profil') {
  await page.getByRole('tab', { name }).filter({ visible: true }).first().click();
}

export async function logout(page: Page) {
  await openTab(page, 'Profil');
  await tap(page, 'Abmelden');
  await expect(page.getByText('Abmelden?')).toBeVisible();
  await tap(page, 'Abmelden');
  await expect(page.getByText('Willkommen zurück')).toBeVisible();
}
