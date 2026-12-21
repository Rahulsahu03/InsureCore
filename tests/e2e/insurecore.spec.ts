import { test, expect } from '@playwright/test';

test.describe('InsureCore E2E Smoke & User Journeys', () => {
  test('landing page renders InsureCore brand and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Insurance Made Simple, Secure and Smart')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Get a Quote' }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: 'Login' })).toBeVisible();
  });

  test('login page allows quick-fill demo account selection', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Underwriter' }).click();
    await expect(page.locator('input[type="email"]')).toHaveValue('underwriter@insurecore.demo');
  });
});
