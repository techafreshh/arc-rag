import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC13: a custom composer `stop-button` is visible while an answer streams
// and clicking it cancels the run (loading UI clears, no late answer
// lands, the composer is usable again).
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// stop-button, message-user, user-message, loading-state,
// streaming-indicator, message-assistant, chat-status.

const QUESTION = 'How do I create a buffer in ArcGIS Pro?';
const FOLLOW_UP = 'What is a geodatabase?';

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

test.describe('AC13 stop-button visible while streaming and cancels', () => {
  test('static twin: stop visible while streaming, click cancels, composer reusable', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Stop is visible while the answer streams.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    const stop = page.getByTestId('stop-button');
    await expect(stop).toBeVisible();
    await expect(stop).toHaveText('Stop');

    // Click cancels: loading clears immediately.
    await stop.click();
    await expect(page.getByTestId('loading-state')).toHaveCount(0);
    await expect(page.getByTestId('streaming-indicator')).toHaveCount(0);

    // No late answer lands past the twin 900 ms window.
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('message-assistant')).toHaveCount(0);
    await expect(page.getByText(/illustrative example/i)).toHaveCount(0);

    // The sent user echo stays; status leaves the running state.
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );
    await expect(page.getByTestId('chat-status')).not.toContainText(
      'Working on your answer',
    );

    // Composer is reusable: a fresh question re-arms stop.
    await page.getByTestId('composer-input').fill(FOLLOW_UP);
    await expect(page.getByTestId('send-button')).toBeEnabled();
    await page.getByTestId('send-button').click();
    await expect(page.getByTestId('stop-button')).toBeVisible();
    await expect(page.getByTestId('loading-state')).toBeVisible();

    // The re-armed run settles to the deterministic twin answer.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('loading-state')).toHaveCount(0);
    await expect(page.getByTestId('chat-status')).toContainText(
      'Answer complete',
    );

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: stop visible while streaming, click cancels, composer reusable', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Stop is visible while the run streams (MIN_LOADING_MS floor keeps
    // the loading branch observable even on a fast backend failure).
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    const stop = page.getByTestId('stop-button');
    await expect(stop).toBeVisible();
    await expect(stop).toHaveText('Stop');

    // Click cancels: loading clears without waiting out the floor.
    await stop.click();
    await expect(page.getByTestId('loading-state')).toHaveCount(0);
    await expect(page.getByTestId('streaming-indicator')).toHaveCount(0);

    // No assistant bubble and no offline example follow a user cancel,
    // even past the MIN_LOADING_MS settle window.
    await page.waitForTimeout(3500);
    await expect(page.getByTestId('message-assistant')).toHaveCount(0);
    await expect(page.getByText(/illustrative example/i)).toHaveCount(0);

    // The sent user echo stays; status leaves the running state.
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );
    await expect(page.getByTestId('chat-status')).not.toContainText(
      'Working on your answer',
    );

    // Composer is reusable: typing re-enables send and a second send
    // re-arms stop.
    await page.getByTestId('composer-input').fill(FOLLOW_UP);
    await expect(page.getByTestId('send-button')).toBeEnabled();
    await page.getByTestId('send-button').click();
    await expect(page.getByTestId('stop-button')).toBeVisible();
    await expect(page.getByTestId('loading-state')).toBeVisible();

    // Cancel the re-armed run too so the test settles without waiting
    // out the transport fallback budget.
    await page.getByTestId('stop-button').click();
    await expect(page.getByTestId('loading-state')).toHaveCount(0);
    await expect(page.getByTestId('streaming-indicator')).toHaveCount(0);
    await expect(page.getByTestId('user-message').last()).toContainText(
      FOLLOW_UP,
    );

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
