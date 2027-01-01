import type { Locator } from '@playwright/test';
import { expect, test } from './queue.fixture';

async function focused(control: Locator) {
  await expect(control).toBeFocused();
  await expect(control).toBeInViewport();
  const indicator = await control.evaluate((el) => {
    const style = getComputedStyle(
      el.matches('input') ? (el.closest('.credential-field') ?? el) : el,
    );
    return (
      style.outlineStyle !== 'none' &&
      parseFloat(style.outlineWidth) > 0 &&
      style.outlineColor !== 'rgba(0, 0, 0, 0)'
    );
  });
  expect(indicator, `Focus indicator for ${control}`).toBe(true);
}

test.use({ viewport: { width: 320, height: 568 } });

test('kiosk keyboard selection, validation and reverse order', async ({ page }) => {
  await page.goto('/kiosk');
  const service = page.getByLabel('Select service');
  const mobile = page.getByLabel('Mobile number');
  const ticket = page.getByRole('button', { name: 'Get a ticket' });
  await expect(service).toBeVisible();
  await page.keyboard.press('Tab');
  await focused(service);
  await page.keyboard.press('g');
  await expect(service).toHaveValue('1');
  await page.keyboard.press('Tab');
  await focused(mobile);
  await page.keyboard.press('Tab');
  await focused(ticket);
  await page.keyboard.press('Space');
  await expect(page.getByRole('alert')).toHaveText('Enter a mobile number.');
  await expect(mobile).toHaveAccessibleDescription(/Enter a mobile number/);
  await page.keyboard.press('Shift+Tab');
  await focused(mobile);
  await page.keyboard.press('Shift+Tab');
  await focused(service);
});

for (const [path, label] of [
  ['/admin', 'Password'],
  ['/counter/1', 'Operator secret'],
]) {
  test(`${path} credential visibility and tab order`, async ({ page }) => {
    await page.goto(path);
    const credential = label.toLowerCase();
    const input = page.getByLabel(label, { exact: true });
    const toggle = page.locator('.visibility');
    await expect(input).toBeVisible();
    if (path === '/counter/1') await page.keyboard.press('Tab');
    await focused(input);
    await expect(input).toHaveAttribute('type', 'password');
    await page.keyboard.type('sample');
    await page.keyboard.press('Tab');
    await focused(toggle);
    await expect(toggle).toHaveAccessibleName('Show ' + credential);
    await page.keyboard.press('Space');
    await expect(input).toHaveAttribute('type', 'text');
    await expect(toggle).toHaveAccessibleName('Hide ' + credential);
    await page.keyboard.press('Tab');
    await focused(page.getByRole('button', { name: 'Sign in' }));
    await page.keyboard.press('Shift+Tab');
    await focused(toggle);
    await page.keyboard.press('Enter');
    await expect(input).toHaveAttribute('type', 'password');
    await page.keyboard.press('Shift+Tab');
    await focused(input);
    await expect(input).toHaveValue('sample');
  });
}
