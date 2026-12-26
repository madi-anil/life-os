import { expect, test } from '@playwright/test';

test('end-to-end smoke: join, log in, ick -> board, move, expense, summary, wallpaper export, logout', async ({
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

  // Provide deterministic Turnstile widget stub in browser context for offline CI / local smoke.
  await page.route('https://challenges.cloudflare.com/**', async (route) => {
    if (route.request().url().includes('api.js')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.turnstile = {
            render(container, opts) {
              setTimeout(() => opts.callback('smoke-turnstile-token'), 10);
              return 'smoke-widget';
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
  const username = `smoke_${suffix}_${Date.now().toString().slice(-5)}`;
  const isMobile = testInfo.project.name.includes('iphone');

  // 1. Welcome page & zero horizontal overflow check
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Make 2027 yours.' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflow).toBe(false);

  // 2. Join
  await page.getByRole('link', { name: 'Join with invite' }).click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Name', { exact: true }).fill('Smoke Tester');
  await page.getByLabel('Passcode (4–6 digits)').fill('2468');
  await page.getByLabel('Invite code').fill('SMOKE-INVITE');
  await page.waitForTimeout(100);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/today/);
  await expect(page.getByRole('heading', { name: /Smoke/ })).toBeVisible();

  // 3. Log out and log back in
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
  } else {
    await page.getByRole('button', { name: 'Log out' }).click();
  }
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('link', { name: 'Log in' }).first().click();
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Passcode (4–6 digits)').fill('2468');
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/today/);

  // 4. Add an ick & Add to board
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('link', { name: 'Ick List' }).click();
  } else {
    await page.getByRole('link', { name: 'Ick List' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Ick List' })).toBeVisible();
  await page.getByRole('button', { name: 'Add ick' }).click();
  await page.getByRole('textbox', { name: 'What to drop' }).fill('Late scrolling');
  await page.getByRole('textbox', { name: 'Counter-goal' }).fill('Charge phone in living room');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Charge phone in living room')).toBeVisible();
  await page.getByRole('button', { name: 'Add to board' }).click();

  // 5. Open Board & move card TODO -> IN_PROGRESS -> DONE
  await page.getByRole('link', { name: 'Board' }).click();
  await expect(page.getByText('Charge phone in living room')).toBeVisible();
  await page.getByRole('button', { name: 'Move to In Progress' }).click();
  await page.getByRole('button', { name: 'Move to Done' }).click();
  await expect(page.getByRole('button', { name: 'Move to In Progress' })).toBeVisible();

  // 6. Add expense & check summary + 3-Bucket Flex Money
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('link', { name: 'Money' }).click();
  } else {
    await page.getByRole('link', { name: 'Money' }).click();
  }
  await page.getByRole('button', { name: 'Add expense' }).first().click();
  await page.getByRole('textbox', { name: 'Title' }).fill('Lunch thali');
  await page.getByRole('spinbutton', { name: 'Amount (₹)' }).fill('240.50');
  await page.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByTestId('money-total')).toContainText('240.50');
  await expect(page.getByTestId('safe-to-spend')).toBeVisible();
  await page.getByRole('button', { name: 'Budgets' }).click();
  await page.getByLabel('Food', { exact: true }).fill('1000');
  await page.getByRole('button', { name: 'Save budgets' }).click();
  await expect(page.getByTestId('safe-to-spend')).toContainText('759.50');

  // 7. Vision board export PNG
  await page.getByRole('link', { name: 'Vision' }).click();
  await page
    .getByRole('textbox', { name: 'Anchor quote for 2027' })
    .fill('Steady steps every morning');
  await page.getByRole('button', { name: /Save board/ }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '1320×2868' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain('1320x2868');

  // 7b. Weekly Review drawer -> opt-in Circle -> remove share
  await page.getByRole('link', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Weekly Review' }).click();
  await expect(page.getByText('Completed Tasks', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Habit Strength', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('switch', { name: 'Share summary to Circle' })).not.toBeChecked();
  await page.getByRole('switch', { name: 'Share summary to Circle' }).click();
  await page.getByLabel('Win of the Week').fill('Consistent mornings');
  await page.getByRole('button', { name: 'Finish' }).click();

  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('link', { name: 'Circle' }).click();
  } else {
    await page.getByRole('link', { name: 'Circle' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Circle' })).toBeVisible();
  await expect(page.getByText('Consistent mornings')).toBeVisible();
  await page.getByRole('button', { name: 'Remove my share' }).click();
  await expect(page.getByText('No shares yet this week')).toBeVisible();

  // 7c. Settings -> Reminders & alarms test chime & alert banner + dismiss
  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('link', { name: 'Settings' }).click();
  } else {
    await page.getByRole('link', { name: 'Settings' }).click();
  }
  await expect(page.getByRole('heading', { name: 'Reminders & alarms' })).toBeVisible();
  await page.getByRole('button', { name: 'Test chime & alert' }).click();
  await expect(page.getByText('Test alarm & reminder')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss Test alarm & reminder' }).click();
  await expect(page.getByText('Test alarm & reminder')).toBeHidden();

  // 8. Check no horizontal overflow on logged-in page & log out
  const overflowAfter = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
  expect(overflowAfter).toBe(false);

  if (isMobile) {
    await page.getByRole('button', { name: 'More navigation' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
  } else {
    await page.getByRole('button', { name: 'Log out' }).click();
  }
  await expect(page).toHaveURL(/\/$/);

  expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
  expect(failedRequests, `Failed requests: ${failedRequests.join('; ')}`).toEqual([]);
});
