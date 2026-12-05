import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC7: the settled assistant answer renders markdown typography (heading,
// ordered + unordered lists, inline code, fenced code block with
// `copy-code`) and the copy control flips to `Copied` on click.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-assistant, copy-code, copy-answer, source-card, figure,
// chat-status. Typography classes mirror frontend/src/components/chat/
// Markdown.tsx: md-h, md-list, md-inline-code, language-*.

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

test.describe('AC7 markdown typography with copy-code/Copied', () => {
  test('static twin: typography renders and copy-code flips to Copied', async ({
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

    // Typography nodes render inside the settled bubble.
    await expect(assistant.locator('.md-h').first()).toBeVisible();
    await expect(assistant.locator('.md-h').first()).toContainText(
      'Buffer steps',
    );
    await expect(assistant.locator('.md-list').first()).toBeVisible();
    await expect(assistant.locator('li').first()).toBeVisible();
    await expect(
      assistant.locator('.md-inline-code').first(),
    ).toBeVisible();
    await expect(
      assistant.locator('.md-inline-code').first(),
    ).toContainText('Buffer');
    await expect(
      assistant.locator('code.language-python').first(),
    ).toBeAttached();

    // Evidence nodes stay intact alongside the typography.
    await expect(
      assistant.getByTestId('figure').first(),
    ).toBeAttached();
    await expect(page.getByTestId('source-card').first()).toBeVisible();

    // code-block container wraps the fenced block with copy-code nested inside.
    const codeBlock = assistant.getByTestId('code-block');
    await expect(codeBlock.first()).toBeVisible();
    await expect(
      codeBlock.first().locator('code.language-python'),
    ).toBeAttached();
    await expect(
      codeBlock.first().getByTestId('copy-code'),
    ).toBeVisible();

    // copy-code reads Copy, then flips to Copied on click.
    const copyCode = assistant.getByTestId('copy-code');
    await expect(copyCode.first()).toBeVisible();
    await expect(copyCode.first()).toHaveText('Copy');
    await copyCode.first().click();
    await expect(copyCode.first()).toHaveText('Copied');

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: typography renders and copy-code flips to Copied', async ({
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

    // Typography nodes render inside the settled bubble.
    await expect(assistant.first().locator('.md-h').first()).toBeVisible();
    await expect(
      assistant.first().locator('.md-h').first(),
    ).toContainText('Buffer steps');
    await expect(
      assistant.first().locator('.md-list').first(),
    ).toBeVisible();
    await expect(assistant.first().locator('li').first()).toBeVisible();
    await expect(
      assistant.first().locator('.md-inline-code').first(),
    ).toBeVisible();
    await expect(
      assistant.first().locator('.md-inline-code').first(),
    ).toContainText('Buffer');
    await expect(
      assistant.first().locator('code.language-python').first(),
    ).toBeAttached();

    // Evidence nodes stay intact alongside the typography.
    await expect(
      assistant.first().getByTestId('figure').first(),
    ).toBeAttached();
    await expect(page.getByTestId('source-card').first()).toBeVisible();

    // code-block container wraps the fenced block with copy-code nested inside.
    const liveCodeBlock = assistant.first().getByTestId('code-block');
    await expect(liveCodeBlock.first()).toBeVisible();
    await expect(
      liveCodeBlock.first().locator('code.language-python'),
    ).toBeAttached();
    await expect(
      liveCodeBlock.first().getByTestId('copy-code'),
    ).toBeVisible();

    // copy-code reads Copy, then flips to Copied on click.
    const copyCode = assistant.first().getByTestId('copy-code');
    await expect(copyCode.first()).toBeVisible();
    await expect(copyCode.first()).toHaveText('Copy');
    await copyCode.first().click();
    await expect(copyCode.first()).toHaveText('Copied');

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
