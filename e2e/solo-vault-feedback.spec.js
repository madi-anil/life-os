import { expect, test } from '@playwright/test';

test('default solo mode: Sync Vault nav, no Friend Group controls, Feedback submission', async ({
  page,
}, testInfo) => {
  const consoleErrors = [];
  const failedRequests = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const isExpectedUnauthMe =
        msg.text().includes('status of 401') &&
        (msg.location()?.url || '').includes('/api/auth/me');
      if (!isExpectedUnauthMe) {
        consoleErrors.push(msg.text());
      }
    }
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('/api/auth/me')) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    if (route.request().url().includes('api.js')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.turnstile = {
            render(container, opts) {
              setTimeout(() => opts.callback('smoke-solo-turnstile-token'), 10);
              return 'smoke-solo-widget';
            },
            remove() {}
          };
        `,
      });
    } else {
      await route.fulfill({ status: 200, body: '' });
    }
  });

  const suffix = testInfo.project.name.replace(/[^a-z0-9]/gi, '').toLowerCase();
  const username = `solo_${suffix}_${Date.now().toString().slice(-5)}`;
  const isMobile = testInfo.project.name.includes('iphone');

  // 1. Join new account under default solo mode (ENABLE_GROUP_CIRCLE=false)
  await page.goto('/');
  await page.getByRole('link', { name: 'Join with invite' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Name', { exact: true }).fill('Solo Tester');
  await page.getByLabel('Passcode (4–6 digits)').fill('2468');
  await page.getByLabel('Invite code').fill('SMOKE-INVITE');
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/today/);

  // 2. Navigation shows "Sync Vault" (not "Circle") and the "Feedback" footer/menu link
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
  }
  await expect(page.getByRole('link', { name: 'Sync Vault' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Circle', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Feedback' })).toBeVisible();

  // 3. /circle renders personal Sync Vault view without Friend Group controls
  await page.getByRole('link', { name: 'Sync Vault' }).click();
  await expect(page).toHaveURL(/\/circle/);
  await expect(page.getByRole('heading', { name: 'Sync Vault' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Unlock with Personal PIN' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove my share' })).toHaveCount(0);
  await expect(page.getByText('No shares yet this week')).toHaveCount(0);
  await expect(page.getByText('Weekly Circle Recap')).toHaveCount(0);
  await expect(page.getByText(/\/ \d+ friends/i)).toHaveCount(0);

  const circleOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(circleOverflow).toBe(false);

  // 4. Submit Feedback & Requests from /settings#feedback
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
  }
  await page.getByRole('link', { name: 'Feedback' }).click();
  await expect(page).toHaveURL(/\/settings#feedback/);
  await expect(page.getByRole('heading', { name: 'Feedback & Requests' })).toBeVisible();

  const feedbackPromise = page.waitForResponse(
    (res) => res.url().includes('/api/feedback') && res.request().method() === 'POST',
  );
  await page.getByLabel('Category').selectOption('group_request');
  await page
    .getByLabel('Message')
    .fill('Requesting group mode access for my small study accountability group.');
  await page.getByRole('button', { name: 'Send Feedback' }).click();
  const feedbackRes = await feedbackPromise;
  expect(feedbackRes.status()).toBe(201);
  await expect(page.getByText('Thanks! Your feedback was sent.')).toBeVisible();

  const settingsOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(settingsOverflow).toBe(false);

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(failedRequests, `Failed requests: ${failedRequests.join('; ')}`).toEqual([]);
});
