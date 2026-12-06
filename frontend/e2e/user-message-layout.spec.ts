import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// PRD 7.5 user message layout: the `message-user` bubble is a
// right-aligned chat bubble (max-width 85%, one tighter corner, `pre-wrap`
// so line breaks survive) on both shells (frontend/src/app/globals.css
// and the index.html static twin). This spec proves the computed style
// after send.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-user, user-message.

const QUESTION = 'How do I create a buffer in ArcGIS Pro?';
const MULTILINE_QUESTION = 'line1\nline2';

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

interface UserBubbleLayout {
  marginLeft: number;
  marginRight: number;
  maxWidth: string;
  whiteSpace: string;
  borderTopLeftRadius: string;
  borderTopRightRadius: string;
  borderBottomLeftRadius: string;
  borderBottomRightRadius: string;
}

async function getUserBubbleLayout(page: Page): Promise<UserBubbleLayout> {
  return page.evaluate(() => {
    const bubble = document.querySelector(
      '[data-testid="message-user"]',
    ) as HTMLElement | null;
    if (!bubble) {
      throw new Error('missing [data-testid="message-user"]');
    }
    const style = getComputedStyle(bubble);
    return {
      marginLeft: parseFloat(style.marginLeft),
      marginRight: parseFloat(style.marginRight),
      maxWidth: style.maxWidth,
      whiteSpace: style.whiteSpace,
      borderTopLeftRadius: style.borderTopLeftRadius,
      borderTopRightRadius: style.borderTopRightRadius,
      borderBottomLeftRadius: style.borderBottomLeftRadius,
      borderBottomRightRadius: style.borderBottomRightRadius,
    };
  });
}

function radiusPx(value: string): number {
  return parseFloat(value);
}

async function checkUserMessageLayout(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
  await expect(page.getByTestId('message-user').last()).toContainText(
    QUESTION,
  );

  const layout = await getUserBubbleLayout(page);
  // Right-aligned: the auto left margin absorbs the free space.
  expect(layout.marginLeft).toBeGreaterThan(layout.marginRight);
  expect(layout.maxWidth).toBe('85%');
  expect(layout.whiteSpace).toBe('pre-wrap');
  // One tighter chat-tail corner (bottom-right) vs the other three.
  const tail = radiusPx(layout.borderBottomRightRadius);
  expect(tail).toBeLessThan(radiusPx(layout.borderTopLeftRadius));
  expect(tail).toBeLessThan(radiusPx(layout.borderTopRightRadius));
  expect(tail).toBeLessThan(radiusPx(layout.borderBottomLeftRadius));
}

async function checkMultilinePreserved(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await page.getByTestId('composer-input').fill(MULTILINE_QUESTION);
  await page.getByTestId('send-button').click();
  const userMessage = page.getByTestId('user-message').last();
  await expect(userMessage).toContainText('line1');
  await expect(userMessage).toContainText('line2');
  // The embedded newline must survive rendering (pre-wrap), not collapse.
  const text = await userMessage.evaluate((el) => el.textContent ?? '');
  expect(text).toContain('\n');
  const whiteSpace = await userMessage.evaluate(
    (el) => getComputedStyle(el as HTMLElement).whiteSpace,
  );
  expect(whiteSpace).toBe('pre-wrap');
}

test.describe('PRD 7.5 user message layout', () => {
  test('static twin: user bubble is right-aligned 85% with tighter corner and pre-wrap', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await checkUserMessageLayout(page);
    await checkMultilinePreserved(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: user bubble is right-aligned 85% with tighter corner and pre-wrap', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await checkUserMessageLayout(page);
    await checkMultilinePreserved(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
