import { test, expect } from '@playwright/test';
import { signUp, addApplication } from './helpers';

test('add an application with a date and see it in the list', async ({ page }) => {
  await signUp(page);
  await addApplication(page, 'Acme', 'QA Intern', '2026-12-18');

  const row = page.getByRole('row', { name: /Acme/ });
  await expect(row).toContainText('QA Intern');
  await expect(row).toContainText('2026-12-18');
  await expect(page.getByLabel('Status for Acme')).toHaveValue('applied');
  await expect(page.getByLabel('Company')).toHaveValue('');
});

test('status change is saved and survives a reload', async ({ page }) => {
  await signUp(page);
  await addApplication(page, 'Globex', 'SDET Trainee');

  const status = page.getByLabel('Status for Globex');
  const saved = page.waitForResponse((r) => r.url().includes('/api/applications/') && r.request().method() === 'PATCH');
  await status.selectOption('interview');
  expect((await saved).status()).toBe(200);

  await page.reload();
  await expect(page.getByLabel('Status for Globex')).toHaveValue('interview');
});

test('delete removes the application', async ({ page }) => {
  await signUp(page);
  await addApplication(page, 'Initech', 'Developer');
  await addApplication(page, 'Umbrella', 'Tester');

  await page.getByRole('button', { name: 'Delete Initech' }).click();
  await expect(page.getByRole('row', { name: /Initech/ })).toBeHidden();
  await expect(page.getByRole('row', { name: /Umbrella/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('row', { name: /Initech/ })).toBeHidden();
});

test('company and role are required before adding', async ({ page }) => {
  await signUp(page);
  await page.getByLabel('Role').fill('Developer');
  await page.getByRole('button', { name: 'Add' }).click();

  await expect(page.getByLabel('Company')).toHaveJSProperty('validity.valueMissing', true);
  await expect(page.getByText('No applications yet. Add your first one above.')).toBeVisible();
});

test("one user never sees another user's applications", async ({ page, browser }) => {
  await signUp(page);
  await addApplication(page, 'SecretCorp', 'Developer');

  const other = await browser.newPage();
  await signUp(other);
  await expect(other.getByText('No applications yet. Add your first one above.')).toBeVisible();
  await expect(other.getByRole('row', { name: /SecretCorp/ })).toBeHidden();
  await other.close();
});

test('an expired or tampered session sends the user back to login', async ({ page }) => {
  await signUp(page);
  await page.evaluate(() => localStorage.setItem('token', 'tampered'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
});

test('a slow list shows a loading message, not "No applications yet"', async ({ page }) => {
  await signUp(page);
  await addApplication(page, 'Hooli', 'QA Intern');

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/api/applications', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await expect(page.getByText('Loading your applications…')).toBeVisible();
  await expect(page.getByText('No applications yet')).toBeHidden();

  release();
  await expect(page.getByRole('row', { name: /Hooli/ })).toBeVisible();
});
