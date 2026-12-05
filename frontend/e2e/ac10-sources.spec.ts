import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC10: a trailing `Sources:` line (with the natural blank-line-after-
// heading shape) is rendered once as source cards, never duplicated as
// prose. The deterministic offline answers emit `Sources:`, a blank line,
// then the two evidence bullets; the blank-tolerant trailing-block scan
// must strip the whole block so the bare `Sources:` label never survives
// as a prose paragraph alongside the cards heading.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// loading-state, streaming-indicator, message-assistant, sources-heading,
// source-card. The probe waits for the run to settle (loading-state /
// streaming-indicator clear) and asserts the heading text, the two card
// hrefs, their link attributes, and that the `Sources:` label occurs once
// (heading only, never duplicated as a prose paragraph).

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

async function expectNoDuplicatedSources(
  assistant: ReturnType<Page['getByTestId']>,
) {
  const heading = assistant.getByTestId('sources-heading');
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCount(1);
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

  // The blank-separated trailing block is stripped from the prose: the
  // `Sources:` label renders exactly once (the cards heading), never
  // duplicated as a prose paragraph. The pre-fix failure mode leaves the
  // bare label in a `p.md-p` while the bullets are already cards, so raw
  // markdown assertions (`- [`) can never fail on rendered DOM.
  await expect(
    assistant.getByText('Sources:', { exact: true }),
  ).toHaveCount(1);
  await expect(
    assistant.locator('p.md-p', { hasText: 'Sources:' }),
  ).toHaveCount(0);
}

test.describe('AC10 trailing Source line not duplicated as prose', () => {
  test('static twin: blank-separated block renders once as cards', async ({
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

    await expectNoDuplicatedSources(assistant);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: blank-separated block renders once as cards', async ({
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

    await expectNoDuplicatedSources(assistant.first());

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
