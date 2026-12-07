import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// PRD 7.12 composer chrome: the composer form itself is the white
// 1px-bordered radius-xl card, the send control is a 40px circular icon
// button keeping the Send accessible name, the textarea auto-grows from
// 1 row to at most 6 rows, and Escape blurs the field.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-user.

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

async function computedStyle(
  page: Page,
  testId: string,
  props: string[],
): Promise<Record<string, string>> {
  return page.evaluate(
    ({ id, names }) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) {
        return {};
      }
      const style = getComputedStyle(el);
      const out: Record<string, string> = {};
      for (const name of names) {
        out[name] = style.getPropertyValue(name);
      }
      return out;
    },
    { id: testId, names: props },
  );
}

test.describe('PRD 7.12 composer chrome', () => {
  test('static twin: white card, circular send, auto-grow cap, Escape blur', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    const input = page.getByTestId('composer-input');
    const send = page.getByTestId('send-button');
    await expect(input).toBeVisible();
    await expect(send).toBeVisible();

    // Card chrome lives on the form itself (PRD 5 tokens + 7.12 chrome:
    // 24px radius-xl card with a card shadow, #0079c1 send, 0.85 wash).
    const card = await computedStyle(page, 'composer', [
      'background-color',
      'border-top-width',
      'border-top-style',
      'border-radius',
      'box-shadow',
    ]);
    expect(card['background-color']).toBe('rgb(255, 255, 255)');
    expect(card['border-top-width']).toBe('1px');
    expect(card['border-top-style']).toBe('solid');
    expect(card['border-radius']).toContain('24px');
    expect(card['box-shadow']).not.toBe('none');

    // Brand token + header wash (PRD 5 tokens).
    const sendFillStatic = await computedStyle(page, 'send-button', [
      'background-color',
    ]);
    expect(sendFillStatic['background-color']).toBe('rgb(0, 121, 193)');
    const headerStatic = await computedStyle(page, 'app-header', [
      'background-color',
    ]);
    expect(headerStatic['background-color']).toContain('0.85');

    // Send is a 40x40 circular icon button keeping the Send name.
    const sendBox = await send.boundingBox();
    expect(sendBox).not.toBeNull();
    expect(Math.round(sendBox!.width)).toBe(40);
    expect(Math.round(sendBox!.height)).toBe(40);
    const sendStyle = await computedStyle(page, 'send-button', [
      'border-top-left-radius',
    ]);
    expect(
      parseFloat(sendStyle['border-top-left-radius']),
      `send radius: ${sendStyle['border-top-left-radius']}`,
    ).toBeGreaterThanOrEqual(18);
    await expect(send).toHaveAccessibleName('Send');

    // Field starts at a single row with no auto-grow residue.
    await expect(input).toHaveAttribute('rows', '1');
    const fieldStyle = await computedStyle(page, 'composer-input', [
      'resize',
      'background-color',
      'border-top-width',
      'max-height',
    ]);
    expect(fieldStyle['resize']).toBe('none');
    expect(fieldStyle['border-top-width']).toBe('0px');
    expect(fieldStyle['max-height']).toContain('144px');

    // Typing 6+ lines grows the field, then caps with internal scroll.
    const oneLine = await input.boundingBox().then((b) => b!.height);
    await input.fill(
      ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].join(
        '\n',
      ),
    );
    const grown = await input.boundingBox().then((b) => b!.height);
    expect(grown).toBeGreaterThan(oneLine);
    expect(grown).toBeLessThanOrEqual(160);
    const scrollState = await page.evaluate(() => {
      const el = document.querySelector(
        '[data-testid="composer-input"]',
      ) as HTMLTextAreaElement;
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    });
    expect(scrollState.scrollHeight).toBeGreaterThanOrEqual(
      scrollState.clientHeight,
    );

    // Escape moves focus off the field without sending.
    const sentBefore = await page.getByTestId('message-user').count();
    await input.focus();
    await input.press('Escape');
    const activeAfterEsc = await page.evaluate(
      () => document.activeElement?.getAttribute('data-testid') ?? null,
    );
    expect(activeAfterEsc).not.toBe('composer-input');
    await expect(page.getByTestId('message-user')).toHaveCount(sentBefore);

    // Existing disabled contract unbroken.
    await input.fill('');
    await expect(send).toBeDisabled();
    await input.fill('hello');
    await expect(send).toBeEnabled();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: white card, circular send, auto-grow cap, Escape blur', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    const input = page.getByTestId('composer-input');
    const send = page.getByTestId('send-button');
    await expect(input).toBeVisible();
    await expect(send).toBeVisible();

    // Card chrome lives on the form itself (PRD 5 tokens + 7.12 chrome:
    // 24px radius-xl card with a card shadow, #0079c1 send, 0.85 wash).
    const card = await computedStyle(page, 'composer', [
      'background-color',
      'border-top-width',
      'border-top-style',
      'border-radius',
      'box-shadow',
    ]);
    expect(card['background-color']).toBe('rgb(255, 255, 255)');
    expect(card['border-top-width']).toBe('1px');
    expect(card['border-top-style']).toBe('solid');
    expect(card['border-radius']).toContain('24px');
    expect(card['box-shadow']).not.toBe('none');

    // Brand token + header wash (PRD 5 tokens).
    const sendFillLive = await computedStyle(page, 'send-button', [
      'background-color',
    ]);
    expect(sendFillLive['background-color']).toBe('rgb(0, 121, 193)');
    const headerLive = await computedStyle(page, 'app-header', [
      'background-color',
    ]);
    expect(headerLive['background-color']).toContain('0.85');

    // Send is a 40x40 circular icon button keeping the Send name.
    const sendBox = await send.boundingBox();
    expect(sendBox).not.toBeNull();
    expect(Math.round(sendBox!.width)).toBe(40);
    expect(Math.round(sendBox!.height)).toBe(40);
    const sendStyle = await computedStyle(page, 'send-button', [
      'border-top-left-radius',
    ]);
    expect(
      parseFloat(sendStyle['border-top-left-radius']),
      `send radius: ${sendStyle['border-top-left-radius']}`,
    ).toBeGreaterThanOrEqual(18);
    await expect(send).toHaveAccessibleName('Send');

    // Field starts at a single row with no auto-grow residue.
    await expect(input).toHaveAttribute('rows', '1');
    const fieldStyle = await computedStyle(page, 'composer-input', [
      'resize',
      'border-top-width',
      'max-height',
    ]);
    expect(fieldStyle['resize']).toBe('none');
    expect(fieldStyle['border-top-width']).toBe('0px');
    expect(fieldStyle['max-height']).toContain('144px');

    // Typing 6+ lines grows the field, then caps with internal scroll.
    const oneLine = await input.boundingBox().then((b) => b!.height);
    await input.fill(
      ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].join(
        '\n',
      ),
    );
    const grown = await input.boundingBox().then((b) => b!.height);
    expect(grown).toBeGreaterThan(oneLine);
    expect(grown).toBeLessThanOrEqual(160);
    const scrollState = await page.evaluate(() => {
      const el = document.querySelector(
        '[data-testid="composer-input"]',
      ) as HTMLTextAreaElement;
      return {
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      };
    });
    expect(scrollState.scrollHeight).toBeGreaterThanOrEqual(
      scrollState.clientHeight,
    );

    // Escape moves focus off the field without sending.
    const sentBefore = await page.getByTestId('message-user').count();
    await input.focus();
    await input.press('Escape');
    const activeAfterEsc = await page.evaluate(
      () => document.activeElement?.getAttribute('data-testid') ?? null,
    );
    expect(activeAfterEsc).not.toBe('composer-input');
    await expect(page.getByTestId('message-user')).toHaveCount(sentBefore);

    // Existing disabled contract unbroken.
    await input.fill('');
    await expect(send).toBeDisabled();
    await input.fill('hello');
    await expect(send).toBeEnabled();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
