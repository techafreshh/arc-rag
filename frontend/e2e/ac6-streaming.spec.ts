import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC6: sending a message streams the answer into a `message-assistant`
// bubble while `streaming-indicator` is present, then the indicator
// disappears and the `copy-answer` control appears.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-user, user-message, loading-state, streaming-indicator,
// tool-activity, message-assistant, copy-answer, chat-status,
// suggestion-card.

const QUESTION = 'How do I create a buffer in ArcGIS Pro?';

// Search-phase copy: must resolve to exactly one node page-wide while a
// run is in flight (the tool-activity row owns it; chat-status stays
// generic). Mirrors the black-box conversation probe's exactly-one
// getByText expectation.
const PHASE =
  /Researching documentation…|Searching documentation…|Reading the page…/;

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

test.describe('AC6 streaming into message-assistant', () => {
  test('static twin: indicator present, then message-assistant streams in, then indicator absent with copy-answer', async ({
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
    await expect(page.getByTestId('chat-status')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Phase copy resolves to exactly one node page-wide while loading.
    await expect(page.getByText(PHASE)).toHaveCount(1);

    // The optimistic user echo lands on the first paint after send.
    await expect(page.getByTestId('message-user').last()).toContainText(
      QUESTION,
    );

    // Indicator PRESENT: the loading branch mounts while the answer
    // is still in flight (deterministic 900 ms window in the twin).
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    await expect(page.getByTestId('tool-activity')).toBeVisible();

    // The answer streams into the message-assistant bubble.
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expect(assistant).not.toBeEmpty();
    await expect(assistant).toContainText('illustrative example');

    // Indicator ABSENT: the loading branch unmounts once the answer
    // has landed.
    await expect(page.getByTestId('loading-state')).toHaveCount(0);
    await expect(page.getByTestId('streaming-indicator')).toHaveCount(0);

    // copy-answer is deferred until the stream settles: it renders
    // inside the message-assistant bubble only after loading ends.
    const copy = page.getByTestId('copy-answer');
    await expect(copy).toBeVisible();
    await expect(copy).toHaveText('Copy');
    await expect(page.getByTestId('chat-status')).toContainText(
      'Answer complete',
    );

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: loading shows then settles to the offline example', async ({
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
    // Six per-button suggestion-card hooks (one per starter button).
    const cards = page.getByTestId('suggestion-card');
    await expect(cards).toHaveCount(6);
    await expect(cards.nth(2)).toBeVisible();
    await expect(cards.nth(5)).toBeVisible();
    const cardTags = await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.tagName),
    );
    expect(cardTags).toEqual([
      'BUTTON',
      'BUTTON',
      'BUTTON',
      'BUTTON',
      'BUTTON',
      'BUTTON',
    ]);
    const cardMessages = await cards.evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLElement).dataset.message ?? ''),
    );
    for (const message of cardMessages) {
      expect(message).not.toBe('');
    }
    // Clicking the first card sends its message: the user echo appears
    // and the welcome state hides.
    await cards.nth(0).click();
    await expect(page.getByTestId('message-user').last()).toContainText(
      cardMessages[0].slice(0, 12),
    );
    await expect(page.getByTestId('welcome-state')).toHaveCount(0);
    // Reload to restore the empty state for the streaming run below.
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('suggestion-card')).toHaveCount(6);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Phase copy resolves to exactly one node page-wide while loading.
    await expect(page.getByText(PHASE)).toHaveCount(1);

    // The optimistic user echo lands on the first paint after send.
    await expect(page.getByTestId('message-user').last()).toContainText(
      QUESTION,
    );

    // Loading becomes visible (MIN_LOADING_MS floor keeps it observable
    // even when the backend fails fast).
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();

    // Settle: either a streamed assistant bubble (backend provisioned)
    // or the deterministic offline example (no backend). The offline
    // example is labelled as illustrative and carries the same evidence
    // contract (sources, code, figure) so the run never hangs and never
    // shows a bare notice with no answer.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('streaming-indicator')).toHaveCount(0, {
      timeout: 30_000,
    });
    const assistant = page.getByTestId('message-assistant');
    const status = page.getByTestId('chat-status');
    await expect(
      status,
      'live shell settles to an answer',
    ).toContainText(/Answer complete/, {
      timeout: 30_000,
    });
    // Without a provisioned backend the offline example lands; with a
    // backend the streamed reply lands. Either way the bubble, the
    // deferred copy control, and the evidence nodes are present.
    await expect(assistant.first()).toBeVisible({ timeout: 30_000 });
    await expect(assistant.first()).toContainText('illustrative example');
    await expect(page.getByTestId('copy-answer').first()).toBeVisible();
    await expect(page.getByTestId('source-card').first()).toBeVisible();
    await expect(page.getByTestId('copy-code').first()).toBeVisible();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
