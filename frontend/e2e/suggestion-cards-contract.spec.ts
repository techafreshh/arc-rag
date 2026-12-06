import { expect, test, type Page } from '@playwright/test';

// Issue #124 (AC2 / PRD 7.3): the empty state must expose exactly six
// clickable `suggestion-card` nodes. Regression pin for the exact
// reproduction: `document.querySelectorAll('[data-testid="suggestion-card"]')`
// is 6 on a fresh `/` (not a single wrapper), each node a BUTTON with a
// non-empty data-message. Fresh-state only by design: no clicks, no sends,
// no settle waits — post-send quick-pills behaviour is already correct and
// covered by ac6-streaming.spec.ts / ac12-composer.spec.ts.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): welcome-state, suggestion-card.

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
  await expect(
    page.getByTestId('suggestion-card').first(),
  ).toBeVisible();
}

test.describe('suggestion-card contract (#124 / AC2 / PRD 7.3)', () => {
  test('static twin: six suggestion cards on fresh empty state', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    await checkSuggestionCardsContract(page);
  });

  test('nextjs live shell: six suggestion cards on fresh empty state', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    await checkSuggestionCardsContract(page);
  });
});
