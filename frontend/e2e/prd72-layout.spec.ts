import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// PRD 7.2/7.4 layout: the empty-state `welcome-state` vertically centers
// in the shell, the `jump-to-latest` pill docks bottom-right above the
// composer (never horizontally centered), and message bubbles keep a
// 32px inter-bubble rhythm with 12px inner padding.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): welcome-state, message-list,
// message-assistant, message-user, jump-to-latest, composer,
// composer-input, send-button, stop-button, loading-state,
// streaming-indicator.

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
// overflows it, then scroll to the very top (firing scroll so the shell
// updates state). Mirrors the ac14-jump.spec.ts helper idiom.
async function scrollAway(page: Page): Promise<number> {
  await page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (el) {
      el.style.setProperty('height', '24px', 'important');
      el.style.setProperty('flex', 'none', 'important');
    }
  });
  return page.evaluate(() => {
    const el = document.querySelector('.message-scroll') as HTMLElement | null;
    if (!el) {
      return -1;
    }
    el.scrollTop = 0;
    el.dispatchEvent(new Event('scroll'));
    return el.scrollTop;
  });
}

async function settleAnswer(page: Page, timeout: number): Promise<void> {
  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
  await expect(page.getByTestId('loading-state')).toBeVisible();
  await expect(page.getByTestId('streaming-indicator')).toBeVisible();
  await expect(page.getByTestId('message-assistant')).toBeVisible({ timeout });
}

async function stopIfRunning(page: Page): Promise<void> {
  const stop = page.getByTestId('stop-button');
  if (await stop.isVisible()) {
    await stop.click();
  }
}

test.describe('PRD 7.2/7.4 layout', () => {
  test('static twin: welcome-state vertically centers in the shell', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('welcome-state')).toBeVisible();

    const centers = await page.evaluate(() => {
      const welcome = document.querySelector(
        '[data-testid="welcome-state"]',
      ) as HTMLElement | null;
      const main = document.querySelector('.shell-main') as HTMLElement | null;
      if (!welcome || !main) {
        throw new Error('missing welcome-state or shell-main');
      }
      const welcomeBox = welcome.getBoundingClientRect();
      const mainBox = main.getBoundingClientRect();
      return {
        welcomeCenterY: welcomeBox.top + welcomeBox.height / 2,
        mainCenterY: mainBox.top + mainBox.height / 2,
      };
    });
    expect(
      Math.abs(centers.welcomeCenterY - centers.mainCenterY),
    ).toBeLessThanOrEqual(120);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: welcome-state vertically centers in the shell', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('welcome-state')).toBeVisible();

    const centers = await page.evaluate(() => {
      const welcome = document.querySelector(
        '[data-testid="welcome-state"]',
      ) as HTMLElement | null;
      const main = document.querySelector('.shell-main') as HTMLElement | null;
      if (!welcome || !main) {
        throw new Error('missing welcome-state or shell-main');
      }
      const welcomeBox = welcome.getBoundingClientRect();
      const mainBox = main.getBoundingClientRect();
      return {
        welcomeCenterY: welcomeBox.top + welcomeBox.height / 2,
        mainCenterY: mainBox.top + mainBox.height / 2,
      };
    });
    expect(
      Math.abs(centers.welcomeCenterY - centers.mainCenterY),
    ).toBeLessThanOrEqual(120);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('static twin: jump pill docks bottom-right above the composer', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('jump-to-latest')).toBeHidden();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();
    await expect(page.getByTestId('loading-state')).toBeVisible();
    expect(await scrollAway(page)).toBe(0);

    const jump = page.getByTestId('jump-to-latest');
    await expect(jump).toBeVisible();
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 15_000,
    });
    await expect(jump).toBeVisible();

    const geometry = await page.evaluate(() => {
      const pill = document.querySelector(
        '[data-testid="jump-to-latest"]',
      ) as HTMLElement | null;
      const list = document.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement | null;
      const composer = document.querySelector(
        '[data-testid="composer"]',
      ) as HTMLElement | null;
      if (!pill || !list || !composer) {
        throw new Error('missing jump pill, message-list, or composer');
      }
      return {
        pill: pill.getBoundingClientRect().toJSON(),
        list: list.getBoundingClientRect().toJSON(),
        composer: composer.getBoundingClientRect().toJSON(),
        left: getComputedStyle(pill).left,
      };
    });
    // Docked to the right gutter, not horizontally centered.
    expect(geometry.list.x + geometry.list.width - (geometry.pill.x + geometry.pill.width)).toBeLessThanOrEqual(
      40,
    );
    expect(geometry.pill.x - geometry.list.x).toBeGreaterThan(40);
    // Above the composer dock.
    expect(geometry.pill.y + geometry.pill.height).toBeLessThanOrEqual(
      geometry.composer.y + 1,
    );

    await jump.click();
    await expect(page.getByTestId('jump-to-latest')).toBeHidden();
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: jump pill docks bottom-right above the composer', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('jump-to-latest')).toHaveCount(0);

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();
    await expect(page.getByTestId('loading-state')).toBeVisible();
    expect(await scrollAway(page)).toBe(0);

    const jump = page.getByTestId('jump-to-latest');
    await expect(jump).toBeVisible();
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 60_000,
    });
    await expect(jump).toBeVisible();

    const geometry = await page.evaluate(() => {
      const pill = document.querySelector(
        '[data-testid="jump-to-latest"]',
      ) as HTMLElement | null;
      const list = document.querySelector(
        '[data-testid="message-list"]',
      ) as HTMLElement | null;
      const composer = document.querySelector(
        '[data-testid="composer"]',
      ) as HTMLElement | null;
      if (!pill || !list || !composer) {
        throw new Error('missing jump pill, message-list, or composer');
      }
      return {
        pill: pill.getBoundingClientRect().toJSON(),
        list: list.getBoundingClientRect().toJSON(),
        composer: composer.getBoundingClientRect().toJSON(),
      };
    });
    // Docked to the right gutter, not horizontally centered.
    expect(geometry.list.x + geometry.list.width - (geometry.pill.x + geometry.pill.width)).toBeLessThanOrEqual(
      40,
    );
    expect(geometry.pill.x - geometry.list.x).toBeGreaterThan(40);
    // Above the composer dock.
    expect(geometry.pill.y + geometry.pill.height).toBeLessThanOrEqual(
      geometry.composer.y + 1,
    );

    await jump.click();
    await expect(page.getByTestId('jump-to-latest')).toHaveCount(0);
    await stopIfRunning(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('static twin: bubbles keep the 32px rhythm with 12px inner padding', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await settleAnswer(page, 15_000);

    const rhythm = await page.evaluate(() => {
      const el = document.querySelector('.message-bubble') as HTMLElement | null;
      if (!el) {
        throw new Error('missing message-bubble');
      }
      const style = getComputedStyle(el);
      return {
        marginTop: Number.parseFloat(style.marginTop),
        paddingTop: Number.parseFloat(style.paddingTop),
      };
    });
    expect(Math.abs(rhythm.marginTop - 32)).toBeLessThanOrEqual(2);
    expect(Math.abs(rhythm.paddingTop - 12)).toBeLessThanOrEqual(2);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: bubbles keep the 32px rhythm with 12px inner padding', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await settleAnswer(page, 60_000);

    const rhythm = await page.evaluate(() => {
      const el = document.querySelector('.message-bubble') as HTMLElement | null;
      if (!el) {
        throw new Error('missing message-bubble');
      }
      const style = getComputedStyle(el);
      return {
        marginTop: Number.parseFloat(style.marginTop),
        paddingTop: Number.parseFloat(style.paddingTop),
      };
    });
    expect(Math.abs(rhythm.marginTop - 32)).toBeLessThanOrEqual(2);
    expect(Math.abs(rhythm.paddingTop - 12)).toBeLessThanOrEqual(2);
    await stopIfRunning(page);
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
