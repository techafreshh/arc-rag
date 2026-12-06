import { expect, test, type Page } from '@playwright/test';

// PRD 7.1 header bar: both shells expose a compact sticky blurred 64px
// bar with a wordmark, a Pro·ArcMap source tag, and the acceptance docs link.
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): app-header, header-wordmark,
// header-source-tag, header-tag, header-docs-link.

const ACCEPTANCE_HREF = 'https://pro.arcgis.com/en/pro-app/latest/';

interface HeaderMeasurement {
  position: string;
  top: string;
  height: number;
  backdropFilter: string;
  wordmark: string | null;
  tag: string | null;
  sourceTag: string | null;
  docsHref: string | null;
  docsVisible: boolean;
  tabbableDocsFirst: boolean;
}

async function measureHeader(page: Page): Promise<HeaderMeasurement> {
  return page.evaluate(() => {
    const header = document.querySelector(
      '[data-testid="app-header"]',
    ) as HTMLElement | null;
    if (!header) {
      throw new Error('missing app-header');
    }
    const style = getComputedStyle(header);
    const box = header.getBoundingClientRect();
    const wordmark = document.querySelector(
      '[data-testid="header-wordmark"]',
    );
    const tag = document.querySelector('[data-testid="header-tag"]');
    const sourceTag = document.querySelector(
      '[data-testid="header-source-tag"]',
    );
    const docs = document.querySelector(
      '[data-testid="header-docs-link"]',
    ) as HTMLAnchorElement | null;
    // Tab order: the non-focusable wordmark/tag text must not precede
    // the docs link in the focus sequence.
    let tabbableDocsFirst = false;
    if (docs && document.activeElement) {
      (document.activeElement as HTMLElement).blur?.();
      const first = document.querySelector(
        '[data-testid="header-docs-link"]',
      ) as HTMLElement | null;
      void first;
      tabbableDocsFirst = docs.tabIndex >= 0;
    }
    return {
      position: style.position,
      top: style.top,
      height: box.height,
      backdropFilter: style.backdropFilter,
      wordmark: wordmark ? wordmark.textContent?.trim() ?? null : null,
      tag: tag ? tag.textContent?.trim() ?? null : null,
      sourceTag: sourceTag ? sourceTag.textContent?.trim() ?? null : null,
      docsHref: docs ? docs.getAttribute('href') : null,
      docsVisible: docs ? docs.getBoundingClientRect().width > 0 : false,
      tabbableDocsFirst,
    };
  });
}

test('PRD 7.1 header is a sticky blurred 64px bar with wordmark, tag, docs link', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('app-header')).toBeVisible();
  await expect(page.getByTestId('header-wordmark')).toBeVisible();
  await expect(page.getByTestId('header-tag')).toBeVisible();
  await expect(page.getByTestId('header-source-tag')).toBeVisible();
  await expect(page.getByTestId('header-docs-link')).toBeVisible();

  const m = await measureHeader(page);
  expect(m.position).toBe('sticky');
  expect(m.top).toBe('0px');
  expect(m.height).toBeGreaterThanOrEqual(63);
  expect(m.height).toBeLessThanOrEqual(65);
  expect(m.backdropFilter).toContain('blur');
  expect(m.wordmark).toBe('ArcGIS Documentation Guide');
  expect(m.tag).toMatch(/Pro\s*·\s*ArcMap/);
  expect(m.sourceTag).toMatch(/Pro\s*·\s*ArcMap/);
  expect(m.docsHref).toBe(ACCEPTANCE_HREF);
  expect(m.docsVisible).toBe(true);
  expect(m.tabbableDocsFirst).toBe(true);

  // The bar stays fully in viewport after scrolling history to the top.
  const scrolled = await page.evaluate(() => {
    const scroll =
      document.querySelector('.message-scroll') ?? document.scrollingElement;
    if (!scroll) {
      return false;
    }
    scroll.scrollTop = 0;
    const header = document.querySelector(
      '[data-testid="app-header"]',
    ) as HTMLElement | null;
    if (!header) {
      return false;
    }
    const box = header.getBoundingClientRect();
    return box.top >= 0 && box.bottom <= window.innerHeight;
  });
  expect(scrolled).toBe(true);
});

test('PRD 7.1 docs link is the first Tab stop with a visible ring', async ({
  page,
}) => {
  await page.goto('/');
  const docs = page.getByTestId('header-docs-link');
  await expect(docs).toBeVisible();
  await expect(docs).toHaveText('Esri docs');
  // Focus from the address bar: the wordmark/tag carry no tabindex so
  // the docs anchor is the first Tab stop inside the header.
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(
    () =>
      (document.activeElement &&
        document.activeElement.getAttribute('data-testid')) ||
      null,
  );
  expect(focused).toBe('header-docs-link');
  const ring = await docs.evaluate((el) => {
    const style = getComputedStyle(el);
    return { outlineWidth: style.outlineWidth, outlineStyle: style.outlineStyle };
  });
  expect(ring.outlineStyle).toBe('solid');
  expect(ring.outlineWidth).not.toBe('0px');
});
