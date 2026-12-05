import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC18: at 768px and 1440px viewports the chat renders as a single
// centered 760px column with a composer that stays pinned while history
// scrolls, and zero horizontal overflow.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// stop-button, message-list, message-assistant, chat-status,
// composer-hint. The `.composer-dock` footer and the `--layout-max` token
// carry the centered/sticky contract this spec proves.

const QUESTION = 'How do I create a buffer in ArcGIS Pro?';

async function collectConsoleErrors(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (msg: ConsoleMessage) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (err: Error) => {
    errors.push(String(err));
  });
  return errors;
}

interface LayoutMeasurement {
  width: number;
  left: number;
  right: number;
  position: string;
  bottom: string;
  dockTop: number;
  dockBottom: number;
  viewportHeight: number;
  scrollWidth: number;
  innerWidth: number;
}

async function measureLayout(page: Page): Promise<LayoutMeasurement> {
  return page.evaluate(() => {
    const composer = document.querySelector(
      '[data-testid="composer"]',
    ) as HTMLElement | null;
    const dock = document.querySelector('.composer-dock') as HTMLElement | null;
    if (!composer || !dock) {
      throw new Error('missing composer or composer-dock');
    }
    const box = composer.getBoundingClientRect();
    const dockBox = dock.getBoundingClientRect();
    const style = getComputedStyle(dock);
    const viewport = document.documentElement.clientWidth;
    return {
      width: box.width,
      left: box.x,
      right: viewport - (box.x + box.width),
      position: style.position,
      bottom: style.bottom,
      dockTop: dockBox.top,
      dockBottom: dockBox.bottom,
      viewportHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
}

// Builds one answered run (so the message list can scroll under the
// pinned dock), then asserts the centered-760px column, the sticky dock,
// and zero horizontal overflow. Returns collected console errors.
async function checkDesktopLayout(
  page: Page,
  width: number,
  height: number,
): Promise<string[]> {
  const errors = await collectConsoleErrors(page);
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();

  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
  await expect(page.getByTestId('message-assistant')).toBeVisible({
    timeout: 60_000,
  });
  // Settle any still-running live transport so the run ends cleanly.
  // (The twin keeps a hidden stop-button in the DOM, so gate on
  // visibility rather than count.)
  const stop = page.getByTestId('stop-button');
  if (await stop.isVisible()) {
    await stop.click();
  }

  // Centered 760px column, sticky dock, no overflow.
  let layout = await measureLayout(page);
  expect(layout.width).toBeGreaterThanOrEqual(759);
  expect(layout.width).toBeLessThanOrEqual(761);
  expect(Math.abs(layout.left - layout.right)).toBeLessThanOrEqual(2);
  expect(layout.position).toBe('sticky');
  expect(layout.bottom).toBe('0px');
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth + 1);

  // Scroll the history to the top: the dock must stay fully inside the
  // viewport while the message list scrolls above it.
  await page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (el) {
      el.scrollTop = 0;
      el.dispatchEvent(new Event('scroll'));
    }
  });
  layout = await measureLayout(page);
  expect(layout.width).toBeGreaterThanOrEqual(759);
  expect(layout.width).toBeLessThanOrEqual(761);
  expect(layout.position).toBe('sticky');
  expect(layout.bottom).toBe('0px');
  expect(layout.dockTop).toBeGreaterThanOrEqual(0);
  expect(layout.dockBottom).toBeLessThanOrEqual(layout.viewportHeight + 1);
  expect(Math.abs(layout.left - layout.right)).toBeLessThanOrEqual(2);
  expect(layout.scrollWidth).toBeLessThanOrEqual(layout.innerWidth + 1);

  return errors;
}

test.describe('AC18 desktop 760px centered column, sticky composer, no overflow', () => {
  test('static twin at 768px: centered 760px column, sticky dock, no overflow', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await checkDesktopLayout(page, 768, 800);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell at 768px: centered 760px column, sticky dock, no overflow', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await checkDesktopLayout(page, 768, 800);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('static twin at 1440px: centered 760px column, sticky dock, no overflow', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await checkDesktopLayout(page, 1440, 900);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell at 1440px: centered 760px column, sticky dock, no overflow', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await checkDesktopLayout(page, 1440, 900);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
