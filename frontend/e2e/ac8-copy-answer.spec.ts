import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC8: the settled assistant answer exposes a `copy-answer` control that
// copies the answer text and flips to `Copied` feedback.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// loading-state, streaming-indicator, message-assistant, copy-answer.
// The probe clicks only after the run settles (loading-state /
// streaming-indicator clear) and asserts the visible Copy -> Copied flip;
// clipboard byte-equality is not asserted because headless clipboard
// permissions vary.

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

test.describe('AC8 copy-answer copies text and shows Copied', () => {
  test('static twin: copy-answer reads Copy then flips to Copied', async ({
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

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expect(assistant).toContainText('illustrative example');

    // copy-answer reads Copy on the settled answer, then flips to Copied.
    const copyAnswer = assistant.getByTestId('copy-answer');
    await expect(copyAnswer).toBeVisible();
    await expect(copyAnswer).toHaveText('Copy');
    await copyAnswer.click();
    await expect(copyAnswer).toHaveText('Copied');
    await expect(copyAnswer).toHaveAttribute('aria-label', 'Copied');

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: copy-answer reads Copy then flips to Copied', async ({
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

    // Settle: the loading branch unmounts once the offline example lands.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 30_000 });
    await expect(assistant.first()).toContainText('illustrative example');

    // copy-answer is deferred until the run settles, then flips on click.
    const copyAnswer = assistant.first().getByTestId('copy-answer');
    await expect(copyAnswer).toBeVisible();
    await expect(copyAnswer).toHaveText('Copy');
    await copyAnswer.click();
    await expect(copyAnswer).toHaveText('Copied');

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
