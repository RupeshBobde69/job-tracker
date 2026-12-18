import { test, expect } from '@playwright/test';
import { signUp, logIn } from './helpers';

// Next.js adds its own role="alert" route announcer, so error checks are scoped to the form.

test('new user can sign up and sees an empty list', async ({ page }) => {
  await signUp(page);
  await expect(page.getByText('No applications yet. Add your first one above.')).toBeVisible();
});

test('user stays logged in after a reload, and can log out and back in', async ({ page }) => {
  const email = await signUp(page);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();

  await logIn(page, email);
  await expect(page.getByRole('button', { name: 'Log out' })).toBeVisible();
});

test('wrong password shows an error and stays on the login form', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: 'Log out' }).click();

  await logIn(page, email, 'not-the-password');
  await expect(page.locator('form').getByRole('alert')).toHaveText('wrong email or password');
  await expect(page.getByRole('button', { name: 'Log out' })).toBeHidden();
});

test('signing up twice with the same email is rejected', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('button', { name: 'Log out' }).click();

  await page.getByRole('button', { name: 'New here? Create an account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.locator('form').getByRole('alert')).toHaveText('email already registered');
});

test('a fresh visitor sees the login form, not the tracker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.getByLabel('Company')).toBeHidden();
});
