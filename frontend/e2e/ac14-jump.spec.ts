import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC14: a user who scrolls up away from the live tail while an answer
// streams is not yanked back on new renders, and a visible
// `jump-to-latest` control returns to the live bottom in one click.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// stop-button, message-list, message-user, user-message, loading-state,
// streaming-indicator, message-assistant, jump-to-latest, chat-status.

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

// Force a short scroll viewport so the short pre-answer content already
// overflows it with the top farther than the 48px near-bottom tolerance
// from the tail, then scroll to the very top (firing scroll so the shell
// updates state). Returns the scrollTop observed right after scrolling away.
async function scrollAway(page: Page): Promise<number> {
  await page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (el) {
      el.style.setProperty('height', '24px', 'important');
      el.style.setProperty('flex', 'none', 'important');
    }
  });
  const top = await page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (!el) {
      return -1;
    }
    el.scrollTop = 0;
    el.dispatchEvent(new Event('scroll'));
    return el.scrollTop;
  });
  return top;
}

async function distanceFromBottom(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (!el) {
      return -1;
    }
    return el.scrollHeight - el.scrollTop - el.clientHeight;
  });
}

async function scrollTopOf(page: Page): Promise<number> {
  return page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    return el ? el.scrollTop : -1;
  });
}

test.describe('AC14 jump-to-latest on scroll away during streaming', () => {
  test('static twin: scroll away shows jump, no yank, click returns to bottom', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Empty state shows no jump control (twin keeps the node hidden).
    await expect(page.getByTestId('jump-to-latest')).toBeHidden();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // While the answer streams, scroll away from the live tail.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    const top = await scrollAway(page);
    expect(top).toBe(0);

    // The jump control appears with the acceptance copy.
    const jump = page.getByTestId('jump-to-latest');
    await expect(jump).toBeVisible();
    await expect(jump).toContainText('Jump to latest');

    // The twin answer lands (~900 ms): the reader is not yanked back.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 15_000,
    });
    expect(await scrollTopOf(page)).toBe(top);
    await expect(jump).toBeVisible();

    // One click returns to the live bottom and hides the control.
    await jump.click();
    expect(await distanceFromBottom(page)).toBeLessThanOrEqual(48);
    await expect(page.getByTestId('jump-to-latest')).toBeHidden();

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: scroll away shows jump, no yank, click returns to bottom', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    // Empty state mounts no jump control.
    await expect(page.getByTestId('jump-to-latest')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // While the run streams, scroll away from the live tail.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    const top = await scrollAway(page);
    expect(top).toBe(0);

    // The jump control appears with the acceptance copy.
    const jump = page.getByTestId('jump-to-latest');
    await expect(jump).toBeVisible();
    await expect(jump).toContainText('Jump to latest');

    // The settled answer lands without yanking the scrolled-away reader.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 60_000,
    });
    expect(await scrollTopOf(page)).toBe(top);
    await expect(jump).toBeVisible();

    // One click returns to the live bottom and hides the control.
    await jump.click();
    expect(await distanceFromBottom(page)).toBeLessThanOrEqual(48);
    await expect(page.getByTestId('jump-to-latest')).toHaveCount(0);

    // Cancel any still-running transport so the run settles cleanly.
    const stop = page.getByTestId('stop-button');
    if (await stop.count()) {
      await stop.click();
    }

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
