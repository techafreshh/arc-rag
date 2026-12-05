import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC12: the composer is a native textarea contract — `Enter` sends,
// `Shift+Enter` inserts a newline without sending, and Send is natively
// disabled for empty/whitespace drafts.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// composer-hint, message-user, message-assistant, loading-state.

const PLACEHOLDER = 'Ask about ArcGIS Pro or ArcMap…';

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

test.describe('AC12 composer Enter/Shift+Enter/disabled contract', () => {
  test('static twin: placeholder, hint, disabled states, Enter sends, Shift+Enter newline', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Placeholder resolves through the native textarea attribute.
    const placeholderInput = page.getByPlaceholder(PLACEHOLDER);
    await expect(placeholderInput).toHaveCount(1);
    await expect(placeholderInput).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    // Hint copy stays under composer-hint.
    await expect(page.getByTestId('composer-hint')).toContainText(
      'Enter to send',
    );

    // Footer disclaimer copy stays under composer-disclaimer.
    await expect(page.getByTestId('composer-disclaimer')).toContainText(
      'Answers are grounded',
    );
    await expect(page.getByTestId('composer-disclaimer')).toContainText(
      'verify important steps',
    );

    const input = page.getByTestId('composer-input');
    const send = page.getByTestId('send-button');

    // Send is natively disabled for empty and whitespace-only drafts.
    await expect(send).toBeDisabled();
    await input.fill('   ');
    await expect(send).toBeDisabled();
    await input.fill('hello');
    await expect(send).toBeEnabled();

    // Plain Enter sends: a message-user echo lands for the draft.
    await input.fill('hello');
    await input.press('Enter');
    const userMessages = page.getByTestId('message-user');
    await expect(userMessages.filter({ hasText: 'hello' })).toHaveCount(1);

    // Settle the deterministic twin answer before the newline probe.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 15_000,
    });
    const sentCount = await userMessages.count();

    // Shift+Enter inserts exactly one newline and sends nothing.
    await input.fill('line1');
    await input.press('Shift+Enter');
    await expect(input).toHaveValue('line1\n');
    // The draft is also observable as textarea text content: the composer
    // mirrors the value into the child text node synchronously, so the
    // text-content idiom the black-box conversation probe uses observes
    // the same draft without sending.
    await expect(input).toContainText('line1');
    await expect(userMessages).toHaveCount(sentCount);
    await expect(send).toBeEnabled();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: placeholder, hint, disabled states, Enter sends, Shift+Enter newline', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Placeholder resolves through the native textarea attribute.
    const placeholderInput = page.getByPlaceholder(PLACEHOLDER);
    await expect(placeholderInput).toHaveCount(1);
    await expect(placeholderInput).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    // Hint copy stays under composer-hint.
    await expect(page.getByTestId('composer-hint')).toContainText(
      'Enter to send',
    );

    // Footer disclaimer copy stays under composer-disclaimer.
    await expect(page.getByTestId('composer-disclaimer')).toContainText(
      'Answers are grounded',
    );
    await expect(page.getByTestId('composer-disclaimer')).toContainText(
      'verify important steps',
    );

    const input = page.getByTestId('composer-input');
    const send = page.getByTestId('send-button');

    // Send is natively disabled for empty and whitespace-only drafts.
    await expect(send).toBeDisabled();
    await input.fill('   ');
    await expect(send).toBeDisabled();
    await input.fill('hello');
    await expect(send).toBeEnabled();

    // Plain Enter sends: a message-user echo lands for the draft.
    await input.fill('hello');
    await input.press('Enter');
    const userMessages = page.getByTestId('message-user');
    await expect(userMessages.filter({ hasText: 'hello' }).first()).toBeVisible(
      { timeout: 15_000 },
    );

    // Settle the run before the newline probe.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(page.getByTestId('message-assistant').first()).toBeVisible({
      timeout: 30_000,
    });
    const sentCount = await userMessages.count();

    // Shift+Enter inserts exactly one newline and sends nothing.
    await input.fill('line1');
    await input.press('Shift+Enter');
    await expect(input).toHaveValue('line1\n');
    // The draft is also observable as textarea text content: the composer
    // mirrors the value into the child text node synchronously, so the
    // text-content idiom the black-box conversation probe uses observes
    // the same draft without sending.
    await expect(input).toContainText('line1');
    await expect(userMessages).toHaveCount(sentCount);
    await expect(send).toBeEnabled();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
