import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// PRD 7.5 user message surface: the `message-user` bubble renders the
// brand surface (#0079c1 background, white text) on both shells
// (frontend/src/app/globals.css and the index.html static twin). This
// spec proves the computed style after send.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-user.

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

async function getUserBubbleColors(
  page: Page,
): Promise<{ backgroundColor: string; color: string }> {
  return page.evaluate(() => {
    const bubble = document.querySelector(
      '[data-testid="message-user"]',
    ) as HTMLElement | null;
    if (!bubble) {
      throw new Error('missing [data-testid="message-user"]');
    }
    const style = getComputedStyle(bubble);
    return { backgroundColor: style.backgroundColor, color: style.color };
  });
}

async function checkUserMessageSurface(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
  await expect(page.getByTestId('message-user').last()).toContainText(
    QUESTION,
  );
  const colors = await getUserBubbleColors(page);
  expect(colors.backgroundColor).toBe('rgb(0, 121, 193)');
  expect(colors.color).toBe('rgb(255, 255, 255)');
}

test.describe('PRD 7.5 user message surface', () => {
  test('static twin: user bubble is brand #0079c1 with white text', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await checkUserMessageSurface(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: user bubble is brand #0079c1 with white text', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await checkUserMessageSurface(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
