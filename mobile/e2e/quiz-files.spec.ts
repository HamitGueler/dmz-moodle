import { expect, Page, test } from '@playwright/test';
import { join } from 'node:path';
import { DEMO_PASSWORD, login, tap, unique } from './helpers';

/** Per API angemeldet, damit der Aufbau nicht über die Oberfläche läuft; geprüft wird die Abgabe in der App. */
async function token(page: Page, username: string) {
  const res = await page.request.post('/api/v1/auth/login', { data: { username, password: DEMO_PASSWORD } });
  expect(res.ok()).toBeTruthy();
  return { Authorization: `Bearer ${((await res.json()) as { token: string }).token}` };
}

test('Schüler·in gibt eine Datei ab, die Lehrkraft sieht und bewertet sie (echtes Backend)', async ({ page }) => {
  const teacher = await token(page, 'lehrer');
  const title = unique('Hausaufgabenkurs');
  const course = (await (await page.request.post('/api/v1/courses', { headers: teacher, data: { title, description: '', audience: 'Enrolled' } })).json()) as { id: string; sections: { id: string }[] };
  await page.request.post(`/api/v1/courses/${course.id}/status`, { headers: teacher, data: { status: 'Published' } });
  await page.request.post(`/api/v1/courses/${course.id}/members`, { headers: teacher, data: { username: 'schueler', role: 'Student' } });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  const image = (await (await page.request.post(`/api/v1/courses/${course.id}/quiz-images`, { headers: teacher, multipart: { file: { name: 'karte.png', mimeType: 'image/png', buffer: png } } })).json()) as { id: string };
  const quiz = (await (
    await page.request.post(`/api/v1/courses/${course.id}/sections/${course.sections[0]!.id}/quizzes`, {
      headers: teacher,
      data: {
        title: 'Abschrift', description: '', required: false, dueAt: null, visible: true,
        questions: [
          { kind: 'SingleChoice', prompt: 'Was zeigt das Bild?', points: 1, imageId: image.id, options: [{ text: 'Eine Karte', correct: true }, { text: 'Einen Kalender', correct: false }] },
          { kind: 'FileUpload', prompt: 'Lade deine Abschrift hoch.', points: 4, options: [] },
          { kind: 'Audio', prompt: 'Nimm Sure 1 auf oder lade eine Audiodatei hoch.', points: 3, options: [] },
        ],
      },
    })
  ).json()) as { id: string };

  await login(page, 'schueler');
  await page.goto(`/kurse/${course.id}/quiz/${quiz.id}`);
  await expect(page.getByText('Lade deine Abschrift hoch.')).toBeVisible();
  await expect(page.getByLabel('Bild zu Frage 1')).toBeVisible();

  await page.getByRole('radio', { name: 'Eine Karte' }).click();
  const chooser = page.waitForEvent('filechooser');
  await tap(page, 'Datei wählen');
  await (await chooser).setFiles(join(__dirname, 'fixtures', 'arbeitsblatt.pdf'));
  await expect(page.getByText('arbeitsblatt.pdf').first()).toBeVisible();
  await tap(page, 'Abgeben');
  await expect(page.getByText('Quiz abgeben?')).toBeVisible();
  await tap(page, 'Abgeben');
  await expect(page.getByText('Erfolgreich abgegeben').first()).toBeVisible();
  await expect(page.getByText('arbeitsblatt.pdf').first()).toBeVisible();
  await expect(page.getByText('(keine Datei abgegeben)')).toBeVisible();

  const submissions = (await (await page.request.get(`/api/v1/courses/${course.id}/quizzes/${quiz.id}/submissions`, { headers: teacher })).json()) as { answers: { fileName: string | null; fileUrl: string | null }[] }[];
  const file = submissions[0]!.answers.find((a) => a.fileName)!;
  expect(file.fileName).toBe('arbeitsblatt.pdf');
  expect((await page.request.get(file.fileUrl!)).ok()).toBeTruthy();
});
