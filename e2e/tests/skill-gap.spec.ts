import { test, expect } from '@playwright/test';
import { signUp } from './helpers';

// The browser's call to /api/skill-gap is stubbed, so this tests the UI without an OpenAI key or cost.
// The real endpoint is covered by server/test/api/skillGap.test.ts.
const JD = 'We are hiring a QA intern who knows Playwright, TypeScript, REST APIs, Postman and SQL basics.';

test('shows matched and missing skills from the AI check', async ({ page }) => {
  await signUp(page);
  await page.route('**/api/skill-gap', (route) =>
    route.fulfill({
      json: {
        summary: 'Strong on APIs, needs Playwright.',
        matched: ['REST APIs', 'SQL'],
        missing: [{ skill: 'Playwright', importance: 'must-have', how_to_learn: 'Official Playwright tutorial.' }],
      },
    }),
  );

  await page.getByLabel('Job description').fill(JD);
  await page.getByLabel('Your skills').fill('Java, SQL, REST APIs');
  await page.getByRole('button', { name: 'Check my fit' }).click();

  const result = page.getByLabel('Skill gap result');
  await expect(result).toContainText('Strong on APIs, needs Playwright.');
  await expect(result.getByRole('listitem').filter({ hasText: 'SQL' })).toBeVisible();
  await expect(result).toContainText('Playwright (must-have): Official Playwright tutorial.');
});

test('shows a friendly error when the AI feature is unavailable', async ({ page }) => {
  await signUp(page);
  await page.route('**/api/skill-gap', (route) => route.fulfill({ status: 503, json: { error: 'AI feature is not configured' } }));

  await page.getByLabel('Job description').fill(JD);
  await page.getByLabel('Your skills').fill('Java');
  await page.getByRole('button', { name: 'Check my fit' }).click();

  await expect(page.getByRole('form', { name: 'Skill gap check' }).getByRole('alert')).toHaveText('AI feature is not configured');
  await expect(page.getByRole('button', { name: 'Check my fit' })).toBeEnabled();
});
