import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC2 / PRD 7.3: the empty state carries six `suggestion-card` starter
// buttons (the grid div is layout only); `nth(1)`/`nth(5)` clicks send
// their message as a user echo and the follow-up pills keep six nodes
// mounted after the welcome card hides.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): welcome-state, suggestion-card,
// composer, composer-input, send-button, message-user, message-assistant,
// loading-state, chat-status.

const TITLES = [
  'Buffer in ArcGIS Pro',
  'Geodatabase basics',
  'Export map to PDF',
  'Georeference in ArcMap',
  'Clip vs Intersect',
  'ArcPy batch processing',
];

const MESSAGES = [
  'How do I create a buffer in ArcGIS Pro?',
  'What is a geodatabase?',
  'How to export a map to PDF?',
  'How do I georeference in ArcMap?',
  "What's the difference between Clip and Intersect?",
  'How to use ArcPy for batch processing?',
];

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

async function expectEmptyStateCards(page: Page): Promise<void> {
  // The issue's own repro: exactly six querySelectorAll nodes.
  const count = await page.evaluate(
    () => document.querySelectorAll('[data-testid=suggestion-card]').length,
  );
  expect(count, 'querySelectorAll suggestion-card nodes').toBe(6);
  const cards = page.getByTestId('suggestion-card');
  await expect(cards).toHaveCount(6);
  // Every node is a visible button carrying its starter title.
  const tags = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll('[data-testid=suggestion-card]'),
    ).map((el) => el.tagName),
  );
  expect(tags).toEqual(['BUTTON', 'BUTTON', 'BUTTON', 'BUTTON', 'BUTTON', 'BUTTON']);
  for (let i = 0; i < TITLES.length; i += 1) {
    await expect(cards.nth(i)).toBeVisible();
    await expect(cards.nth(i)).toHaveText(TITLES[i]);
  }
}

test.describe('AC2 six suggestion cards in empty state', () => {
  test('static twin: count-6, nth(1)/nth(5) clicks send, pills keep six', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('welcome-state')).toBeVisible();
    await expectEmptyStateCards(page);

    // nth(1) click sends its message as a user echo.
    await page.getByTestId('suggestion-card').nth(1).click();
    const userMessages = page.getByTestId('message-user');
    await expect(userMessages.last()).toContainText(MESSAGES[1]);
    // The welcome card hides but the follow-up pills keep six nodes.
    await expect(page.getByTestId('welcome-state')).toHaveCount(0);
    await expect(page.getByTestId('suggestion-card')).toHaveCount(6);

    // Settle the deterministic twin answer before the follow-up click
    // (clicks while a run is in flight are refused).
    await expect(page.getByTestId('message-assistant').last()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('loading-state')).toHaveCount(0);

    // nth(5) follow-up click sends a second user echo.
    await page.getByTestId('suggestion-card').nth(5).click();
    await expect(userMessages).toHaveCount(2);
    await expect(userMessages.last()).toContainText(MESSAGES[5]);
    await expect(page.getByTestId('message-assistant').last()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('loading-state')).toHaveCount(0);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: count-6, nth(1)/nth(5) clicks send, pills keep six', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('welcome-state')).toBeVisible();
    await expectEmptyStateCards(page);

    // nth(1) click sends its message as a user echo.
    await page.getByTestId('suggestion-card').nth(1).click();
    const userMessages = page.getByTestId('message-user');
    await expect(userMessages.last()).toContainText(MESSAGES[1], {
      timeout: 15_000,
    });
    // The welcome card hides but the follow-up pills keep six nodes.
    await expect(page.getByTestId('welcome-state')).toHaveCount(0);
    await expect(page.getByTestId('suggestion-card')).toHaveCount(6);

    // Settle the run (MIN_LOADING_MS floor, offline example without a
    // provisioned backend) before the follow-up click.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('message-assistant').first()).toBeVisible({
      timeout: 30_000,
    });
    const sentCount = await userMessages.count();

    // nth(5) follow-up click sends another user echo.
    await page.getByTestId('suggestion-card').nth(5).click();
    await expect(userMessages).toHaveCount(sentCount + 1, {
      timeout: 15_000,
    });
    await expect(userMessages.last()).toContainText(MESSAGES[5]);
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('message-assistant').first()).toBeVisible({
      timeout: 30_000,
    });

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
