import { expect, test, type Page } from '@playwright/test';

// PRD 7.2 suggestion grid: 1 column on mobile (360px), 2 columns on
// tablet and desktop (640px and up). The former `@media (min-width:
// 64rem)` 3-column override was deleted from both stylesheets
// (frontend/src/app/globals.css and the index.html static twin), so the
// `@media (min-width: 40rem)` 2-column rule governs every viewport ≥
// 640px. This spec proves the computed column count plus the
// six-card button shape (hook + data-message + titles in order) from
// the static welcome state, then proves one card click sends: only the
// optimistic user echo is awaited, so no backend answer run is required.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, suggestion-card, message-user.

// Six starter topics in order: each suggestion-card button owns its
// title as visible text and its send payload as data-message.
const SUGGESTION_TITLES = [
  'Buffer in ArcGIS Pro',
  'Geodatabase basics',
  'Export map to PDF',
  'Georeference in ArcMap',
  'Clip vs Intersect',
  'ArcPy batch processing',
];

const SUGGESTION_MESSAGES = [
  'How do I create a buffer in ArcGIS Pro?',
  'What is a geodatabase?',
  'How to export a map to PDF?',
  'How do I georeference in ArcMap?',
  "What's the difference between Clip and Intersect?",
  'How to use ArcPy for batch processing?',
];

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
  // The grid container itself carries no hook: all six hooks live on
  // the native buttons.
  await expect(
    page.locator('div[data-testid="suggestion-card"]'),
  ).toHaveCount(0);
  // Per-button shape proof with strict-safe locators only (.nth(i) /
  // .first() / toHaveCount): every card is a native button with a
  // non-empty distinct data-message and the starter title in order.
  const cards = page.getByTestId('suggestion-card');
  for (let i = 0; i < SUGGESTION_TITLES.length; i++) {
    const card = cards.nth(i);
    await expect(card).toBeVisible();
    await expect(card).toHaveText(SUGGESTION_TITLES[i]);
    expect(await card.evaluate((el) => el.tagName)).toBe('BUTTON');
    expect(await card.getAttribute('data-message')).toBe(
      SUGGESTION_MESSAGES[i],
    );
  }
  expect(await countTracks(page)).toBe(expectedTracks);
  // Clicking a card sends its message: the optimistic user echo lands.
  await cards.nth(2).click();
  await expect(page.getByTestId('message-user').last()).toContainText(
    SUGGESTION_MESSAGES[2],
  );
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
