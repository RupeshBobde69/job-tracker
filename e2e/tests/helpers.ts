import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'password123';

// Each test gets its own user, so tests can run in parallel without cleaning the database.
export function uniqueEmail(): string {
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

export async function signUp(page: Page, email = uniqueEmail()): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
  return email;
}

export async function logIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}

export async function addApplication(page: Page, company: string, role: string, appliedOn?: string): Promise<void> {
  await page.getByLabel('Company').fill(company);
  await page.getByLabel('Role').fill(role);
  if (appliedOn) await page.getByLabel('Applied on').fill(appliedOn);
  await page.getByRole('button', { name: 'Add' }).click();
  await expect(page.getByRole('row', { name: new RegExp(company) })).toBeVisible();
}
