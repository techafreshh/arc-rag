import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC17: the full keyboard-only path is Tab-reachable with a visible brand
// focus ring in both shells — suggestion buttons, header docs link,
// composer input, send/stop, copy controls, source cards, links, the
// figure button, and the lightbox close control (Tab stays pinned inside
// the aria-modal dialog, Esc returns focus to the opener).
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): header-docs-link, suggestion-card,
// composer, composer-input, send-button, message-assistant, copy-answer,
// source-card, figure, image-lightbox, lightbox, lightbox-close.
// Ring tokens mirror frontend/src/app/globals.css: 2px solid brand
// outline on :focus-visible. Tab counts are never hardcoded: every stop
// loops Tab presses until the target testid/class is focused.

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

interface FocusedInfo {
  testid: string | null;
  classes: string;
  tag: string | null;
}

async function focusedInfo(page: Page): Promise<FocusedInfo> {
  return page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return {
      testid: active ? active.getAttribute('data-testid') : null,
      classes: active ? String(active.className ?? '') : '',
      tag: active ? active.tagName : null,
    };
  });
}

// Focused control must show the brand ring: a real outline, not none/0px.
async function expectFocusedRing(page: Page) {
  const ring = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) {
      return { width: '', style: '' };
    }
    const computed = getComputedStyle(active);
    return {
      width: computed.outlineWidth,
      style: computed.outlineStyle,
    };
  });
  expect(ring.style).not.toBe('none');
  expect(ring.width).not.toBe('0px');
}

// Press Tab until `matches` describes document.activeElement (generous
// bound, DOM order), then assert the visible ring on the focused stop.
async function tabUntil(
  page: Page,
  matches: (info: FocusedInfo) => boolean,
  label: string,
  bound = 80,
) {
  for (let i = 0; i < bound; i += 1) {
    const info = await focusedInfo(page);
    if (matches(info)) {
      await expectFocusedRing(page);
      return info;
    }
    await page.keyboard.press('Tab');
  }
  const info = await focusedInfo(page);
  throw new Error(
    `AC17: Tab never reached ${label}; stuck on ${info.tag} testid=${info.testid} class=${info.classes}`,
  );
}

const isDocsLink = (info: FocusedInfo) =>
  info.testid === 'header-docs-link';
const isSuggestionStop = (info: FocusedInfo) =>
  info.tag === 'BUTTON' && info.classes.includes('suggestion-card');
const isComposerInput = (info: FocusedInfo) =>
  info.testid === 'composer-input';
const isSendButton = (info: FocusedInfo) =>
  info.testid === 'send-button';
const isCopyAnswer = (info: FocusedInfo) =>
  info.testid === 'copy-answer';
const isSourceCard = (info: FocusedInfo) =>
  info.testid === 'source-card';
const isMdLink = (info: FocusedInfo) =>
  info.tag === 'A' && info.classes.includes('md-link');
const isFigureButton = (info: FocusedInfo) =>
  info.tag === 'BUTTON' && info.classes.includes('md-figure-button');
const isLightboxClose = (info: FocusedInfo) =>
  info.testid === 'lightbox-close';

async function provePreSendReach(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await expect(page.getByTestId('composer-input')).toBeVisible();

  // Start from the top: blur whatever autofocused so Tab walks DOM order.
  await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  });

  // Docs link, a suggestion button, and the composer input each take
  // focus with a visible ring. The natively disabled Send is correctly
  // skipped by Tab here; it is reached after the composer is filled.
  await tabUntil(page, isDocsLink, 'header-docs-link');
  await tabUntil(page, isSuggestionStop, 'suggestion button');
  await tabUntil(page, isComposerInput, 'composer-input');

  // Fill the composer: Send enables and becomes a Tab stop with a ring.
  await page.getByTestId('composer-input').fill('hello');
  await expect(page.getByTestId('send-button')).toBeEnabled();
  // Filling keeps focus in the textarea, so one Tab walk reaches Send.
  await tabUntil(page, isSendButton, 'send-button');
}

async function askBufferQuestion(page: Page) {
  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
}

async function provePostSendReach(page: Page, errors: string[]) {
  const assistant = page.getByTestId('message-assistant').first();
  await expect(assistant).toBeVisible({ timeout: 30_000 });
  await expect(assistant).toContainText('illustrative example');

  // Restart the Tab walk from the top: blur the send control (mouse
  // click focus never matches :focus-visible) so the first Tab lands
  // on the docs link with the ring, then walk forward in DOM order.
  await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  });
  await tabUntil(page, isDocsLink, 'header-docs-link');

  // Copy control, source cards, and the figure button each take focus
  // with a visible ring, in DOM order.
  await tabUntil(page, isCopyAnswer, 'copy-answer');
  await tabUntil(page, isSourceCard, 'source-card');
  const sourceCards = page.getByTestId('source-card');
  expect(await sourceCards.count()).toBeGreaterThanOrEqual(1);

  // Inline markdown links share the md-link ring token with ChatLink;
  // the deterministic Buffer answer carries its URLs as source cards,
  // so assert the token on any md-link present without failing when the
  // answer shape carries none (the structural test pins the token).
  const mdLinkCount = await assistant.locator('.md-link').count();
  if (mdLinkCount > 0) {
    await tabUntil(page, isMdLink, 'md-link');
  } else {
    // Probe the shared token directly: a focused md-link must still
    // resolve the brand ring from the live stylesheet.
    const probeRing = await page.evaluate(() => {
      const probe = document.createElement('a');
      probe.href = '#';
      probe.className = 'md-link';
      probe.textContent = 'probe';
      document.body.appendChild(probe);
      probe.focus();
      const computed = getComputedStyle(probe);
      const ring = {
        width: computed.outlineWidth,
        style: computed.outlineStyle,
      };
      probe.remove();
      return ring;
    });
    expect(probeRing.style).not.toBe('none');
    expect(probeRing.width).not.toBe('0px');
  }

  await tabUntil(page, isFigureButton, 'figure button');

  // Enter on the figure button opens the dialog with focus on close.
  const openerLabel = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return active ? active.getAttribute('aria-label') : null;
  });
  expect(openerLabel).toMatch(/Open image/);
  await page.keyboard.press('Enter');
  const lightbox = page.getByTestId('image-lightbox');
  await expect(lightbox).toBeVisible();
  const closeButton = page.getByTestId('lightbox-close');
  await expect(closeButton).toBeFocused();
  await expectFocusedRing(page);

  // Tab stays pinned on the close control behind the aria-modal overlay.
  await page.keyboard.press('Tab');
  await expect(closeButton).toBeFocused();
  await expectFocusedRing(page);

  // Esc closes and focus returns to the figure button that opened it.
  await page.keyboard.press('Escape');
  await expect(lightbox).toHaveCount(0);
  const returned = await focusedInfo(page);
  expect(returned.tag).toBe('BUTTON');
  expect(returned.classes).toContain('md-figure-button');

  expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
}

test.describe('AC17 keyboard-only reach with visible focus ring', () => {
  test('static twin: Tab reach, visible ring, pinned lightbox Tab, Esc focus return', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await provePreSendReach(page);
    await askBufferQuestion(page);
    await provePostSendReach(page, errors);
  });

  test('nextjs live shell: Tab reach, visible ring, pinned lightbox Tab, Esc focus return', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await provePreSendReach(page);
    await askBufferQuestion(page);

    // Settle: the loading branch unmounts once the offline example lands.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    await provePostSendReach(page, errors);
  });
});
