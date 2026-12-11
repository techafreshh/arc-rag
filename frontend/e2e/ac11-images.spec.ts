import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC11: markdown images render as a figure with a caption, the thumbnail
// is a button that opens the image-lightbox dialog, and both the close
// button and Esc close it with focus returning to the opener.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// message-assistant, figure, md-figcaption, image-lightbox, lightbox,
// lightbox-close, chat-status. Figure/lightbox classes mirror
// frontend/src/components/chat/Markdown.tsx: md-figure-button, md-img,
// md-img-fallback.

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

async function askBufferQuestion(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('composer')).toBeVisible();
  await expect(page.getByTestId('composer-input')).toBeVisible();

  await page.getByTestId('composer-input').fill(QUESTION);
  await page.getByTestId('send-button').click();
}

async function expectOpenerFocus(page: Page, figureButtonLabel: string) {
  const focused = await page.evaluate(() => {
    const active = document.activeElement;
    return {
      tag: active ? active.tagName : null,
      label: active ? active.getAttribute('aria-label') : null,
    };
  });
  expect(focused.tag).toBe('BUTTON');
  expect(focused.label).toBe(figureButtonLabel);
}

async function proveFigureLightbox(page: Page, errors: string[]) {
  const assistant = page.getByTestId('message-assistant').first();
  await expect(assistant).toBeVisible({ timeout: 30_000 });
  await expect(assistant).toContainText('illustrative example');

  // Figure with a caption renders inside the settled bubble.
  const figure = assistant.getByTestId('figure').first();
  await expect(figure).toBeAttached();
  await expect(figure.getByRole('button').first()).toBeVisible();
  await expect(figure.locator('figcaption').first()).toContainText(
    'Buffer diagram',
  );

  const opener = figure.getByRole('button').first();
  const openerLabel = await opener.getAttribute('aria-label');
  expect(openerLabel).toMatch(/Open image/);

  // PRD 7.9: the hidden fallback never takes layout space, so the figure
  // button measures exactly the image (no always-visible dashed box
  // duplicating the caption). Proved at desktop and 360px widths. The
  // React shell renders no fallback node at all; toBeHidden passes for
  // both that and the twin's hidden span.
  await expect(figure.locator('.md-img').first()).toBeVisible();
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(figure.locator('.md-img-fallback')).toBeHidden();
    const rects = await page.evaluate(() => {
      const btn = document.querySelector(
        '[data-testid="figure"] .md-figure-button',
      ) as HTMLElement | null;
      const img = btn
        ? (btn.querySelector('.md-img') as HTMLElement | null)
        : null;
      if (!btn || !img) return null;
      return {
        buttonHeight: btn.getBoundingClientRect().height,
        imageHeight: img.getBoundingClientRect().height,
      };
    });
    expect(rects).not.toBeNull();
    expect(
      Math.abs(rects!.buttonHeight - rects!.imageHeight),
    ).toBeLessThanOrEqual(2);
  }

  // Open via the thumbnail button: the dialog mounts with focus inside.
  await opener.click();
  const lightbox = page.getByTestId('image-lightbox');
  await expect(lightbox).toBeVisible();
  await expect(page.getByTestId('lightbox')).toBeVisible();
  const closeButton = page.getByTestId('lightbox-close');
  await expect(closeButton).toBeVisible();
  await expect(closeButton).toHaveText('×');
  await expect(closeButton).toHaveAttribute('aria-label', 'Close image');
  await expect(closeButton).toBeFocused();

  // PRD 7.9 tokens: overlay wash, enlarged-image cap, and 1px borders.
  const overlayBg = await page.evaluate(() => {
    const el = document.querySelector('[data-testid="image-lightbox"]');
    return el ? getComputedStyle(el).backgroundColor : null;
  });
  expect(overlayBg).toMatch(/15\s*,\s*23\s*,\s*42/);
  const overlayAlpha = overlayBg ? Number(overlayBg.replace(/.*,(\s*[\d.]+)\s*\)\s*$/, '$1')) : NaN;
  expect(overlayAlpha).toBeCloseTo(0.82, 2);

  const lightboxMetrics = await page.evaluate(() => {
    const img = document.querySelector('.md-lightbox-img') as HTMLElement | null;
    const cs = img ? getComputedStyle(img) : null;
    return img && cs
      ? {
          maxHeightPx: Number.parseFloat(cs.maxHeight),
          viewportH: window.innerHeight,
          borderWidth: cs.borderTopWidth,
          borderStyle: cs.borderTopStyle,
        }
      : null;
  });
  expect(lightboxMetrics).not.toBeNull();
  expect(lightboxMetrics!.viewportH).toBeGreaterThan(0);
  expect(lightboxMetrics!.maxHeightPx).toBeCloseTo(lightboxMetrics!.viewportH * 0.9, 0);
  expect(lightboxMetrics!.borderWidth).toBe('1px');
  expect(lightboxMetrics!.borderStyle).toBe('solid');

  const thumbBorder = await page.evaluate(() => {
    const img = document.querySelector('.md-img') as HTMLElement | null;
    const cs = img ? getComputedStyle(img) : null;
    return cs ? { width: cs.borderTopWidth, style: cs.borderTopStyle } : null;
  });
  expect(thumbBorder?.width).toBe('1px');
  expect(thumbBorder?.style).toBe('solid');

  // Esc closes and focus returns to the opener.
  await page.keyboard.press('Escape');
  await expect(lightbox).toHaveCount(0);
  await expectOpenerFocus(page, openerLabel ?? '');

  // Open again, close via the close button: same focus return.
  await opener.click();
  await expect(lightbox).toBeVisible();
  await expect(page.getByTestId('lightbox-close')).toBeFocused();
  await page.getByTestId('lightbox-close').click();
  await expect(lightbox).toHaveCount(0);
  await expectOpenerFocus(page, openerLabel ?? '');

  expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
}

test.describe('AC11 markdown images in figure with lightbox', () => {
  test('static twin: figure caption, button opens lightbox, Esc/close return focus', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await askBufferQuestion(page);

    await proveFigureLightbox(page, errors);
  });

  test('nextjs live shell: figure caption, button opens lightbox, Esc/close return focus', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await askBufferQuestion(page);

    // Settle: the loading branch unmounts once the offline example lands.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    await proveFigureLightbox(page, errors);
  });

  test('failed image swaps in the labelled fallback without the duplicate box', async ({
    page,
  }) => {
    await askBufferQuestion(page);
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    const assistant = page.getByTestId('message-assistant').first();
    await expect(assistant).toBeVisible({ timeout: 30_000 });
    const figure = assistant.getByTestId('figure').first();
    await expect(figure).toBeAttached();

    // Break the lazy image the way a dead URL would: the error path must
    // reveal the fallback (not keep it hidden) while the caption stays put.
    await figure.locator('.md-img').first().evaluate((node) => {
      (node as HTMLImageElement).src = 'data:image/png;base64,not-an-image';
    });

    const fallback = figure.locator('.md-img-fallback').first();
    await expect(fallback).toBeVisible();
    await expect(fallback).toHaveText('Buffer diagram');
    await expect(figure.locator('.md-img')).toBeHidden();
    await expect(figure.locator('figcaption')).toHaveText('Buffer diagram');

    const geometry = await figure
      .getByRole('button')
      .first()
      .evaluate((button) => {
        const node = button.querySelector(
          '.md-img-fallback',
        ) as HTMLElement | null;
        return {
          buttonHeight: button.getBoundingClientRect().height,
          fallbackHeight: node ? node.getBoundingClientRect().height : 0,
        };
      });
    expect(geometry.fallbackHeight).toBeGreaterThan(0);
    expect(geometry.buttonHeight).toBeGreaterThan(0);
  });
});
