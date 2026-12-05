import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC9: the settled assistant answer renders a visible `sources-heading`
// plus `source-card` links to pro/desktop arcgis with target _blank and
// rel containing noopener, instead of leaving trailing `Sources:` lines
// as inline prose.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// loading-state, streaming-indicator, message-assistant, sources-heading,
// source-card. The probe waits for the run to settle (loading-state /
// streaming-indicator clear) and asserts the heading text, the two card
// hrefs, their link attributes, and that the prose no longer carries the
// raw trailing `Sources:` bullet lines.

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

async function expectSourcesContract(
  assistant: ReturnType<Page['getByTestId']>,
) {
  const heading = assistant.getByTestId('sources-heading');
  await expect(heading).toBeVisible();
  await expect(heading).toHaveText('Sources:');

  const cards = assistant.getByTestId('source-card');
  await expect(cards).toHaveCount(2);

  const hrefs = await cards.evaluateAll((nodes) =>
    nodes.map((node) => (node as HTMLAnchorElement).href),
  );
  expect(hrefs.some((href) => href.includes('pro.arcgis.com'))).toBe(true);
  expect(hrefs.some((href) => href.includes('desktop.arcgis.com'))).toBe(
    true,
  );

  for (let index = 0; index < 2; index += 1) {
    await expect(cards.nth(index)).toHaveAttribute('target', '_blank');
    const rel = await cards.nth(index).getAttribute('rel');
    expect(rel ?? '').toContain('noopener');
  }

  // The trailing `Sources:` material is stripped from the prose: no raw
  // bullet lines with the evidence URLs remain as text in the bubble.
  await expect(assistant).not.toContainText('- [Buffer');
}

test.describe('AC9 sources-heading plus pro/desktop source-cards', () => {
  test('static twin: heading visible with two blank/noopener cards', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expect(assistant).toContainText('illustrative example');

    await expectSourcesContract(assistant);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: heading visible with two blank/noopener cards', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'nextjs-live',
      'nextjs-live project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();
    await expect(page.getByTestId('composer-input')).toBeVisible();

    await page.getByTestId('composer-input').fill(QUESTION);
    await page.getByTestId('send-button').click();

    // Settle: the loading branch unmounts once the offline example lands.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 30_000 });
    await expect(assistant.first()).toContainText('illustrative example');

    await expectSourcesContract(assistant.first());

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
