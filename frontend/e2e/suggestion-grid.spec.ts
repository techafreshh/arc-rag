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
  await expect(page.getByTestId('suggestion-card')).toHaveCount(6);
  expect(await countTracks(page)).toBe(expectedTracks);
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
