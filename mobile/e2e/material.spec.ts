import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { login, tap, unique } from './helpers';

test('PDF hochladen, in der Vorschau blättern und herunterladen', async ({ page }) => {
  const title = unique('Material');
  await login(page, 'lehrer');
  await tap(page, 'Neuer Kurs');
  await page.getByLabel('Kurstitel').fill(title);
  await tap(page, 'Kurs anlegen');
  await expect(page.getByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeVisible();

  const chooser = page.waitForEvent('filechooser');
  await tap(page, 'Datei');
  await (await chooser).setFiles(join(__dirname, 'fixtures', 'arbeitsblatt.pdf'));
  await expect(page.getByText('arbeitsblatt.pdf · 2 KB').filter({ visible: true })).toBeVisible();

  await page.getByRole('button', { name: 'arbeitsblatt ansehen' }).filter({ visible: true }).last().click();
  await expect(page.getByText('Seite 1 von 3')).toBeVisible();
  await page.getByRole('button', { name: 'Nächste Seite' }).click();
  await expect(page.getByText('Seite 2 von 3')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Seite 3 von 3')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nächste Seite' })).toBeDisabled();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Herunterladen', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('arbeitsblatt.pdf');
  await page.getByRole('button', { name: 'Vorschau schließen' }).click();
  await expect(page.getByText('Seite 3 von 3')).toBeHidden();
});
