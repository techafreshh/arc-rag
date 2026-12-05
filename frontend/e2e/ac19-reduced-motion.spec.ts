import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC19: with `prefers-reduced-motion: reduce` emulated, the shell kills
// motion — no loading-dot pulses, no transitions, no smooth scrolling —
// while keeping every resting style identical under normal motion.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// stop-button, message-list, loading-state, streaming-indicator,
// message-assistant, suggestion-card, chat-status.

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

async function reducedMotionSnapshot(page: Page) {
  return page.evaluate(() => {
    const dot = document.querySelector('.loading-dots span') as HTMLElement | null;
    const card = document.querySelector('.suggestion-card') as HTMLElement | null;
    const scroller = document.querySelector('.message-scroll') as HTMLElement | null;
    const root = document.scrollingElement ?? document.documentElement;
    const dotStyle = dot ? getComputedStyle(dot) : null;
    const cardStyle = card ? getComputedStyle(card) : null;
    return {
      hasDot: dot !== null,
      dotAnimationName: dotStyle ? dotStyle.animationName : null,
      dotAnimationDuration: dotStyle ? dotStyle.animationDuration : null,
      hasCard: card !== null,
      cardTransitionDuration: cardStyle ? cardStyle.transitionDuration : null,
      rootScrollBehavior: getComputedStyle(root).scrollBehavior,
      scrollerScrollBehavior: scroller ? getComputedStyle(scroller).scrollBehavior : null,
    };
  });
}

function expectStatic(snap: Awaited<ReturnType<typeof reducedMotionSnapshot>>) {
  // The scoped `.loading-dots span { animation: none; }` override pins
  // the pulse off; the universal guard (0.01ms single iteration) is the
  // backstop if a future animation escapes the scoped list.
  expect(snap.hasDot).toBe(true);
  const frozen =
    snap.dotAnimationName === 'none' ||
    parseFloat(snap.dotAnimationDuration ?? '1') < 0.05;
  expect(frozen).toBe(true);
  // No transitions anywhere under reduced motion.
  expect(snap.hasCard).toBe(true);
  expect(parseFloat(snap.cardTransitionDuration ?? '1')).toBeLessThan(0.05);
  // No smooth scrolling anywhere under reduced motion.
  expect(snap.rootScrollBehavior).toBe('auto');
  expect(snap.scrollerScrollBehavior).toBe('auto');
}

test.describe('AC19 prefers-reduced-motion disables motion', () => {
  test('static twin: reduced motion freezes dots, transitions, smooth scroll', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // While the answer streams, the dots must already be static.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    expectStatic(await reducedMotionSnapshot(page));

    // The settled answer keeps the contract: still no motion.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 15_000,
    });
    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: reduced motion freezes dots, transitions, smooth scroll', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // While the run streams, the dots must already be static.
    await expect(page.getByTestId('loading-state')).toBeVisible();
    await expect(page.getByTestId('streaming-indicator')).toBeVisible();
    expectStatic(await reducedMotionSnapshot(page));

    // The settled answer lands without re-enabling motion.
    await expect(page.getByTestId('message-assistant')).toBeVisible({
      timeout: 60_000,
    });

    // Cancel any still-running transport so the run settles cleanly.
    const stop = page.getByTestId('stop-button');
    if (await stop.count()) {
      await stop.click();
    }

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
