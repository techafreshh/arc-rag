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
    };
  });
}

// Real keyboard proof: blur, then press physical Tabs in a bounded loop
// recording each focused data-testid. Static DOM order and tabIndex
// values diverge from the actual focus sequence (positive tabindex,
// tabindex=-1, display:none, disabled controls), so only real key
// presses catch tab-order regressions. Bound is generous, never hardcoded
// to an exact Tab count.
async function collectHeaderTabSequence(page: Page): Promise<(string | null)[]> {
  await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') {
      active.blur();
    }
  });
  const sequence: (string | null)[] = [];
  for (let i = 0; i < 15; i += 1) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      if (!active) {
        return { testid: null as string | null, insideHeader: false };
      }
      const header = document.querySelector('[data-testid="app-header"]');
      return {
        testid: active.getAttribute('data-testid'),
        insideHeader: header ? header.contains(active) : false,
      };
    });
    sequence.push(focused.testid);
    if (focused.testid === 'header-docs-link') {
      expect(focused.insideHeader).toBe(true);
      break;
    }
  }
  if (!sequence.includes('header-docs-link')) {
    throw new Error('header Tab walk never reached header-docs-link; sequence: ' + String(sequence));
  }
  return sequence;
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

  // Genuine keyboard proof: press real Tabs from a blurred start and
  // record the focus sequence. The non-interactive wordmark/tag spans
  // must never take focus, and the docs link must be the first tabbable
  // stop inside app-header (the PRD 10 skip-link anchor renders before
  // AppHeader, so it is the page-first stop).
  const sequence = await collectHeaderTabSequence(page);
  expect(sequence).toContain('header-docs-link');
  expect(sequence).not.toContain('header-wordmark');
  expect(sequence).not.toContain('header-tag');
  expect(sequence).not.toContain('header-source-tag');
  const docsIndex = sequence.indexOf('header-docs-link');
  const headerStopsBeforeDocs = sequence
    .slice(0, docsIndex)
    .filter((testid) => testid !== 'skip-link' && testid !== null);
  expect(headerStopsBeforeDocs).toEqual([]);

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

test('PRD 7.1 docs link is the first Tab stop inside the header with a visible ring', async ({
  page,
}) => {
  await page.goto('/');
  const docs = page.getByTestId('header-docs-link');
  await expect(docs).toBeVisible();
  await expect(docs).toHaveText('Esri docs');
  // The PRD 10 skip-link anchor renders before AppHeader in both shells,
  // so it is the page-first Tab stop; the docs anchor is the first stop
  // inside the header (second on the page). Walk real Tabs from a blurred
  // start and assert that order.
  const sequence = await collectHeaderTabSequence(page);
  expect(sequence[0]).toBe('skip-link');
  expect(sequence[1]).toBe('header-docs-link');
  const ring = await docs.evaluate((el) => {
    const style = getComputedStyle(el);
    return { outlineWidth: style.outlineWidth, outlineStyle: style.outlineStyle };
  });
  expect(ring.outlineStyle).toBe('solid');
  expect(ring.outlineWidth).not.toBe('0px');
});
