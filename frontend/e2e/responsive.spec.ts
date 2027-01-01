import { expect, test } from './queue.fixture';

const screens = [
  {
    path: '/kiosk',
    card: '.kiosk-card',
    label: 'Mobile number',
    action: 'Get a ticket',
    desktop: 520,
  },
  { path: '/admin', card: '.sign-in-card', label: 'Password', action: 'Sign in', desktop: 400 },
  {
    path: '/counter/1',
    card: '.sign-in-card',
    label: 'Operator secret',
    action: 'Sign in',
    desktop: 400,
  },
];

for (const { path, card, label, action, desktop } of screens) {
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    for (const scale of [100, 200]) {
      test(`${path} at ${width}px with ${scale}% text`, async ({ page }) => {
        await page.setViewportSize({ width, height: width === 320 ? 568 : 850 });
        await page.goto(path);
        const field = page.getByLabel(label, { exact: true });
        const button = page.getByRole('button', { name: action });
        await expect(field).toBeVisible();
        await expect(button).toBeVisible();
        await page.evaluate((percent) => {
          document.documentElement.style.fontSize = percent + '%';
        }, scale);
        await expect(page.locator('html')).toHaveCSS('font-size', scale === 200 ? '32px' : '16px');

        const problems = await page.locator(card).evaluate((card) => {
          const root = document.documentElement;
          const problems: string[] = [];
          if (root.scrollWidth > root.clientWidth) {
            problems.push(`document ${root.scrollWidth}px exceeds ${root.clientWidth}px`);
          }
          const controls = [...card.querySelectorAll('input, button, select')];
          for (const element of [card, ...card.querySelectorAll('*')]) {
            if (!(element instanceof HTMLElement) || !element.clientWidth) continue;
            const rect = element.getBoundingClientRect();
            const name = element.id || element.className || element.tagName;
            if (rect.left < -0.5 || rect.right > root.clientWidth + 0.5) {
              problems.push(`${name} outside viewport at ${rect.left}–${rect.right}px`);
            }
            // Native selectors truncate long options and inputs scroll their values internally.
            // Glyphs can extend past a tight line box without being clipped.
            const clipsY = getComputedStyle(element).overflowY !== 'visible';
            if (
              !element.matches('input, select') &&
              (element.scrollWidth > element.clientWidth + 1 ||
                (clipsY && element.scrollHeight > element.clientHeight + 1))
            ) {
              problems.push(`${name} content exceeds its box`);
            }
          }
          for (const [index, control] of controls.entries()) {
            const rect = control.getBoundingClientRect();
            if (control instanceof HTMLInputElement) {
              const style = getComputedStyle(control);
              const usable =
                control.clientWidth -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight);
              if (usable < 2 * parseFloat(style.fontSize))
                problems.push(`${control.id} only ${usable}px for typing`);
            }
            for (const other of controls.slice(index + 1)) {
              const b = other.getBoundingClientRect();
              if (
                rect.left < b.right &&
                b.left < rect.right &&
                rect.top < b.bottom &&
                b.top < rect.bottom
              ) {
                problems.push(`${control.outerHTML.slice(0, 60)} overlaps ${other.tagName}`);
              }
            }
          }
          return problems;
        });
        expect(problems).toEqual([]);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 1 });
        await expect(button).toBeVisible();
        if (path === '/kiosk') {
          await page.getByLabel('Select service').selectOption({ label: 'General' });
        }
        await button.click({ trial: true });
      });
    }
  }

  test(`${path} centered desktop card at 1440x900`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
    const bounds = await page.locator(card).boundingBox();
    expect(bounds?.width).toBe(desktop);
    expect(bounds?.x).toBe((1440 - desktop) / 2);
  });
}
