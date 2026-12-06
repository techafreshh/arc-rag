import { expect, test, type Page } from '@playwright/test';

// Issue #124 (AC2 / PRD 7.3): the empty state must expose six clickable
// `suggestion-card` nodes. Regression pin for the exact reproduction:
// `document.querySelectorAll('[data-testid="suggestion-card"]')` is 6
// (not a single wrapper), every node is a BUTTON with a non-empty
// data-message, clicking the first card sends its message, and the
// post-send quick-pills state keeps the count at six.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): welcome-state, suggestion-card,
// message-user, chat-status.

async function checkSuggestionCardsContract(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('welcome-state')).toBeVisible();

  // Exact issue reproduction: six hooks, each a clickable button.
  const fresh = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll('[data-testid="suggestion-card"]'),
    ).map((node) => ({
      tag: node.tagName,
      message: node.getAttribute('data-message'),
    })),
  );
  expect(fresh).toHaveLength(6);
  for (const card of fresh) {
    expect(card.tag).toBe('BUTTON');
    expect(card.message).toBeTruthy();
  }
  await expect(page.getByTestId('suggestion-card')).toHaveCount(6);

  // Clicking the first card sends its data-message as the user turn.
  const firstMessage = await page
    .getByTestId('suggestion-card')
    .first()
    .getAttribute('data-message');
  expect(firstMessage).toBeTruthy();
  await page.getByTestId('suggestion-card').first().click();
  await expect(page.getByTestId('message-user').last()).toContainText(
    firstMessage as string,
  );

  // The welcome state unmounts on first send while the quick-pills
  // state takes over with the same six per-button hooks.
  await expect(page.getByTestId('welcome-state')).toHaveCount(0);
  await expect(page.getByTestId('suggestion-card')).toHaveCount(6);

  // After the run settles the hook count is still six.
  await expect(page.getByTestId('chat-status')).toContainText(
    /Answer complete/,
    { timeout: 30_000 },
  );
  const settled = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll('[data-testid="suggestion-card"]'),
    ).map((node) => ({
      tag: node.tagName,
      message: node.getAttribute('data-message'),
    })),
  );
  expect(settled).toHaveLength(6);
  for (const card of settled) {
    expect(card.tag).toBe('BUTTON');
    expect(card.message).toBeTruthy();
  }
}

test.describe('suggestion-card contract (#124 / AC2 / PRD 7.3)', () => {
  test('static twin: six clickable cards fresh and after first send', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionCardsContract(page);
  });

  test('nextjs live shell: six clickable cards fresh and after first send', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionCardsContract(page);
  });
});
