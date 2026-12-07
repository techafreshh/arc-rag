import { expect, test, type Page } from '@playwright/test';

// PRD 7.2 suggestion grid: 1 column on mobile (360px), 2 columns on
// tablet and desktop (640px and up). The former `@media (min-width:
// 64rem)` 3-column override was deleted from both stylesheets
// (frontend/src/app/globals.css and the index.html static twin), so the
// `@media (min-width: 40rem)` 2-column rule governs every viewport ≥
// 640px. This spec proves the computed column count from the static
// welcome state only, so no backend answer run is required.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, suggestion-card.

async function countTracks(page: Page): Promise<number> {
  return page.evaluate(() => {
    const grid = document.querySelector('.suggestion-grid') as HTMLElement | null;
    if (!grid) {
      throw new Error('missing .suggestion-grid');
    }
    const columns = getComputedStyle(grid).gridTemplateColumns;
    return columns.split(/\s+/).filter(Boolean).length;
  });
}

async function checkSuggestionGrid(
  page: Page,
  width: number,
  height: number,
  expectedTracks: number,
): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await expect(page.getByTestId('suggestion-card').first()).toBeVisible();
  expect(await countTracks(page)).toBe(expectedTracks);
}

// PRD 7.3 suggestion-card chrome: 15px semibold title, 16px/20px
// padding, sky #f0f9ff hover, brand-tinted border, and a right arrow
// that nudges 2px on hover. Proved from the static welcome state at
// 1280px only, so no backend answer run is required. The arrow is a
// real span (not a ::after pseudo-element) so innerHTML exposes it.
async function checkSuggestionChrome(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('suggestion-card').first()).toBeVisible();
  const buttons = page.locator('button[data-message]');
  await expect(buttons).toHaveCount(6);
  const first = buttons.first();
  const title = first.locator('.suggestion-title');
  await expect(title).not.toBeEmpty();
  await expect(first.locator('.suggestion-arrow')).toHaveText('→');
  const chrome = await first.evaluate((node) => {
    const button = node as HTMLElement;
    const style = getComputedStyle(button);
    return {
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
    };
  });
  expect(chrome.fontSize).toBe('15px');
  expect(chrome.fontWeight).toBe('600');
  expect(chrome.paddingTop).toBe('16px');
  expect(chrome.paddingBottom).toBe('16px');
  const restTransform = await first
    .locator('.suggestion-arrow')
    .evaluate((node) => getComputedStyle(node as HTMLElement).transform);
  expect(restTransform === 'none' || restTransform === '').toBe(true);
  await first.hover();
  await expect
    .poll(() =>
      first.evaluate(
        (node) => getComputedStyle(node as HTMLElement).backgroundColor,
      ),
    )
    .toBe('rgb(240, 249, 255)');
  // The arrow nudges 2px on x: matrix(1, 0, 0, 1, 2, 0) once the 0.15s
  // transition settles, so poll until the x translation reads ~2.
  await expect
    .poll(() =>
      first
        .locator('.suggestion-arrow')
        .evaluate((node) => getComputedStyle(node as HTMLElement).transform),
    )
    .toMatch(/matrix\(1, 0, 0, 1, 2(, 0)?\)/);
}

test.describe('PRD 7.2 suggestion grid 2 cols desktop', () => {
  test('static twin at 1440px: 2 columns', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionGrid(page, 1440, 900, 2);
  });

  test('nextjs live shell at 1440px: 2 columns', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionGrid(page, 1440, 900, 2);
  });

  test('static twin at 360px: 1 column', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionGrid(page, 360, 800, 1);
  });

  test('nextjs live shell at 360px: 1 column', async ({ page }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionGrid(page, 360, 800, 1);
  });
});

test.describe('PRD 7.3 suggestion-card chrome at 1280px', () => {
  test('static twin: 15px semibold card with arrow and sky hover', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionChrome(page);
  });

  test('nextjs live shell: 15px semibold card with arrow and sky hover', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionChrome(page);
  });
});

// Issue #126 (PRD 7.3 + AC4): each starter card is itself the
// contracted suggestion-card node (six native buttons, one per card).
// Clicking a card sends its own message as a user message. Fresh goto
// per click: the welcome state unmounts on first send.
async function checkSuggestionClickSends(
  page: Page,
  index: number,
  expected: string,
): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('suggestion-card')).toHaveCount(6);
  await page.getByTestId('suggestion-card').nth(index).click();
  await expect(page.getByTestId('message-user').first()).toBeVisible();
  await expect(page.getByTestId('message-user').first()).toContainText(
    expected,
  );
}

test.describe("issue #126 clicking a suggestion-card sends its message", () => {
  test('static twin: each card click sends its own message', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionClickSends(
      page,
      0,
      'How do I create a buffer in ArcGIS Pro?',
    );
    await checkSuggestionClickSends(page, 1, 'What is a geodatabase?');
    await checkSuggestionClickSends(
      page,
      5,
      'How to use ArcPy for batch processing?',
    );
  });

  test('nextjs live shell: each card click sends its own message', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionClickSends(
      page,
      0,
      'How do I create a buffer in ArcGIS Pro?',
    );
    await checkSuggestionClickSends(page, 1, 'What is a geodatabase?');
    await checkSuggestionClickSends(
      page,
      5,
      'How to use ArcPy for batch processing?',
    );
  });
});
