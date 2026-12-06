import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// PRD 10 one h1 per state: the welcome state keeps its `welcome-heading`
// h1, and every later state (loading, settled answer) renders exactly one
// screen-reader-only `conversation-heading` h1. Markdown can never leak a
// second h1: `parseBlocks` demotes `#` to h3 (see
// frontend/src/components/chat/Markdown.tsx).
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// welcome-heading, conversation-heading, loading-state,
// message-assistant, chat-status.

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

test.describe('PRD 10 one h1 per state', () => {
  test('static twin: exactly one h1 in initial, loading, and settled states', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Initial state: the welcome h1 is the only h1.
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('welcome-heading')).toBeVisible();
    await expect(page.getByTestId('conversation-heading')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Loading state: still exactly one h1, now the conversation heading.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('welcome-heading')).toHaveCount(0);
    await expect(page.getByTestId('conversation-heading')).toHaveCount(1);
    await expect(page.getByTestId('conversation-heading')).toContainText(
      'Conversation',
    );

    // Settled state: the answer lands, still exactly one h1.
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expect(assistant).toContainText('illustrative example');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('conversation-heading')).toHaveCount(1);
    await expect(assistant.locator('h1')).toHaveCount(0);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: exactly one h1 in initial, loading, and settled states', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Initial state: the welcome h1 is the only h1.
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('welcome-heading')).toBeVisible();
    await expect(page.getByTestId('conversation-heading')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Loading state: still exactly one h1, now the conversation heading.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('welcome-heading')).toHaveCount(0);
    await expect(page.getByTestId('conversation-heading')).toHaveCount(1);
    await expect(page.getByTestId('conversation-heading')).toContainText(
      'Conversation',
    );

    // Settled state: the loading branch unmounts once the answer lands,
    // still exactly one h1.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });
    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 30_000 });
    await expect(assistant.first()).toContainText('illustrative example');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.getByTestId('conversation-heading')).toHaveCount(1);
    await expect(assistant.first().locator('h1')).toHaveCount(0);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
