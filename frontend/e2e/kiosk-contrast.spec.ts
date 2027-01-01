import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './queue.fixture';

async function contrast(control: Locator, part: 'text' | 'border' | 'placeholder') {
  const measurements = await control.evaluate((element, part) => {
    // The kiosk uses solid sRGB surfaces. Fail explicitly if that assumption changes.
    function luminance(color: string) {
      const rgb = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
      if (!rgb) throw new Error(`Expected opaque sRGB, received ${color}`);
      const [r, g, b] = rgb.slice(1).map((channel) => {
        const x = Number(channel) / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    const style = getComputedStyle(element);
    const ink = part === 'placeholder' ? getComputedStyle(element, '::placeholder') : style;
    if (ink.opacity !== '1' || style.opacity !== '1' || style.backgroundImage !== 'none') {
      throw new Error('Contrast check requires opaque controls with solid backgrounds');
    }
    const foregrounds = new Set<string>();
    const backgrounds = [style.backgroundColor];
    if (part === 'border') {
      for (const side of ['top', 'right', 'bottom', 'left']) {
        if (!parseFloat(style.getPropertyValue(`border-${side}-width`))) {
          throw new Error(`Missing ${side} field boundary`);
        }
        foregrounds.add(style.getPropertyValue(`border-${side}-color`));
      }
      backgrounds.push(getComputedStyle(element.closest('.kiosk-card')!).backgroundColor);
    } else {
      foregrounds.add(ink.color);
    }
    return [...foregrounds].flatMap((foreground) =>
      backgrounds.map((background) => {
        const a = luminance(foreground);
        const b = luminance(background);
        return { foreground, background, ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
      }),
    );
  }, part);
  for (const { foreground, background, ratio } of measurements) {
    expect
      .soft(ratio, `${control} ${part}: ${foreground} on ${background}`)
      .toBeGreaterThanOrEqual(part === 'border' ? 3 : 4.5);
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/kiosk');
  await expect(page.getByLabel('Select service')).toBeVisible();
});

test('unfocused field boundaries against card and fill', async ({ page }) => {
  for (const field of [page.getByLabel('Mobile number'), page.getByLabel('Select service')]) {
    await expect(field).not.toBeFocused();
    await contrast(field, 'border');
  }
});

test('empty mobile placeholder', async ({ page }) => {
  const mobile = page.getByLabel('Mobile number');
  await expect(mobile).toHaveValue('');
  await expect(mobile).toHaveAttribute('placeholder', /\S/);
  await contrast(mobile, 'placeholder');
});

test('enabled ticket text at rest, hover, keyboard focus and press', async ({ page }) => {
  const ticket = page.getByRole('button', { name: 'Get a ticket' });
  await expect(ticket).toBeDisabled();
  await page.getByLabel('Select service').selectOption({ label: 'General' });
  await expect(ticket).toBeEnabled();
  await contrast(ticket, 'text');
  await ticket.hover();
  await contrast(ticket, 'text');
  await page.mouse.move(0, 0);
  await page.getByLabel('Mobile number').focus();
  await page.keyboard.press('Tab');
  await expect(ticket).toBeFocused();
  await contrast(ticket, 'text');
  await ticket.hover();
  await page.mouse.down();
  expect(await ticket.evaluate((el) => el.matches(':active'))).toBe(true);
  await contrast(ticket, 'text');
  await page.mouse.up();
  await expect(page.getByRole('alert')).toContainText('Enter a mobile number');
  await contrast(ticket, 'text');
});

async function scan(page: Page, state: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  await test.info().attach(state, {
    contentType: 'application/json',
    body: JSON.stringify({ violations: result.violations, incomplete: result.incomplete }, null, 2),
  });
  if (result.incomplete.length) {
    test.info().annotations.push({
      type: 'manual review',
      description: state + ': ' + result.incomplete.map((rule) => rule.id).join(', '),
    });
  }
  expect.soft(result.violations, state).toEqual([]);
}

for (const width of [320, 1440]) {
  test(`WCAG A/AA at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 });
    const action = page.getByRole('button', { name: 'Get a ticket' });
    await expect(action).toBeDisabled();
    await scan(page, 'kiosk-initial');
    await page.getByLabel('Select service').selectOption({ label: 'General' });
    await expect(action).toBeEnabled();
    await scan(page, 'kiosk-enabled');
    await action.click();
    await expect(page.getByRole('alert')).toBeVisible();
    await scan(page, 'kiosk-validation');
    for (const path of ['/admin', '/counter/1']) {
      await page.goto(path);
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
      await scan(page, path === '/admin' ? 'admin' : 'operator');
    }
  });
}
