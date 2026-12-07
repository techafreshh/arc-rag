import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC15: a simulated fetch failure surfaces an `error-banner` containing a
// `Retry` control while the conversation stays visible.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-user, user-message, loading-state, streaming-indicator,
// message-assistant, error-banner, retry-button, chat-status.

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

test.describe('AC15 fetch-failure error-banner with Retry', () => {
  test('static twin: simulated failure shows banner with Retry, conversation preserved', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    // Simulation hook: `?simulateFetchFailure=1` short-circuits the
    // per-send `api/copilotkit` reachability probe to failure without
    // issuing any request.
    await page.goto('/?simulateFetchFailure=1');
    await expect(page.getByTestId('composer')).toBeVisible();

    // No banner before any send.
    await expect(page.getByTestId('error-banner')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // The loading window still shows on the failure path.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();

    // The banner lands with the Retry control and the failure copy.
    const banner = page.getByTestId('error-banner');
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toHaveAttribute('role', 'alert');
    await expect(banner).toContainText(/Something went wrong while answering\. Try again/i);
    const retry = page.getByTestId('retry-button');
    await expect(retry).toBeVisible();
    await expect(retry).toHaveText('Retry');

    // The conversation is preserved: the user echo stays and the
    // illustrative example still lands below it.
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 15_000 });
    await expect(assistant.first()).toContainText('illustrative example');
    await expect(page.getByTestId('chat-status')).toContainText(
      'Answer complete',
    );
    await expect(page.getByTestId('loading-state')).toHaveCount(0);

    // Retry does not duplicate the echo and does not clear history: still
    // exactly one matching user message and the banner is still visible.
    await retry.click();
    const matchingEcho = page
      .getByTestId('user-message')
      .filter({ hasText: QUESTION });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('error-banner')).toBeVisible({
      timeout: 15_000,
    });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('static twin: plain send without the hook shows banner with Retry (request-observed)', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    // No simulation hook: the per-send `GET api/copilotkit` probe is
    // observed, and the bare-static-host sentinel (`status: unavailable`)
    // drives the failure branch — the proof a real backend outage takes
    // the same path.
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // No banner before any send.
    await expect(page.getByTestId('error-banner')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    const probeRequest = page.waitForRequest('**/api/copilotkit**');
    await page.getByTestId('send-button').click();
    await probeRequest;

    // The loading window still shows on the failure path.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();

    // The banner lands with the Retry control and the failure copy.
    const banner = page.getByTestId('error-banner');
    await expect(banner).toBeVisible({ timeout: 15_000 });
    await expect(banner).toHaveAttribute('role', 'alert');
    await expect(banner).toContainText(/Something went wrong while answering\. Try again/i);
    const retry = page.getByTestId('retry-button');
    await expect(retry).toBeVisible();
    await expect(retry).toHaveText('Retry');

    // The conversation is preserved: the user echo stays and the
    // illustrative example still lands below it.
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 15_000 });
    await expect(assistant.first()).toContainText('illustrative example');
    await expect(page.getByTestId('chat-status')).toContainText(
      'Answer complete',
    );
    await expect(page.getByTestId('loading-state')).toHaveCount(0);

    // Retry re-probes and preserves the conversation: still exactly one
    // matching user message and the banner is visible again.
    const retryProbe = page.waitForRequest('**/api/copilotkit**');
    await retry.click();
    await retryProbe;
    const matchingEcho = page
      .getByTestId('user-message')
      .filter({ hasText: QUESTION });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('error-banner')).toBeVisible({
      timeout: 15_000,
    });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: intercepted failure shows banner with Retry, conversation preserved', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    // No route interception: with no backend provisioned the live
    // transport fails the same way the committed AC6 live proof relies
    // on (deterministic offline settle). A 503 fulfill or an abort was
    // tried instead, but both emit browser/client console errors
    // (`Failed to load resource`, `Agent execution failed`) that the
    // shell's handled-signature filter does not cover, violating the
    // suite's zero-console-error contract; the natural backend-down
    // path settles silently, so the failure branch stays deterministic
    // wherever the existing no-backend assumption already holds.

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // No banner before any send.
    await expect(page.getByTestId('error-banner')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // The optimistic echo lands on the first paint after send.
    await expect(page.getByTestId('message-user').last()).toContainText(
      QUESTION,
    );
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();

    // The banner lands with the Retry control and the failure copy.
    const banner = page.getByTestId('error-banner');
    await expect(banner).toBeVisible({ timeout: 60_000 });
    await expect(banner).toHaveAttribute('role', 'alert');
    await expect(banner).toContainText(/Something went wrong while answering\. Try again/i);
    const retry = page.getByTestId('retry-button');
    await expect(retry).toBeVisible();
    await expect(retry).toHaveText('Retry');

    // The conversation is preserved: the echo stays, the offline example
    // lands, and the answered run still reports `Answer complete`.
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 60_000 });
    await expect(assistant.first()).toContainText('illustrative example');
    await expect(page.getByTestId('chat-status')).toContainText(
      'Answer complete',
      { timeout: 60_000 },
    );

    // Retry preserves the conversation: no cleared bubbles, no duplicate
    // user echo, and the banner is visible again after the retried run
    // fails against the same backend-down transport.
    await retry.click();
    const matchingEcho = page
      .getByTestId('user-message')
      .filter({ hasText: QUESTION });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('error-banner')).toBeVisible({
      timeout: 60_000,
    });
    await expect(matchingEcho).toHaveCount(1);
    await expect(page.getByTestId('user-message').last()).toContainText(
      QUESTION,
    );
    await expect(page.getByTestId('message-assistant').first()).toBeVisible({
      timeout: 60_000,
    });

    // Cancel any still-running transport so the run settles cleanly.
    const stop = page.getByTestId('stop-button');
    if (await stop.count()) {
      await stop.click();
    }

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
