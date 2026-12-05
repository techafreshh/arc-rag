import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

// AC16: a no-results answer shows explanatory text with zero fabricated
// source-cards.
//
// Hook vocabulary is anchored to this checkout only (see
// playwright.config.ts header): composer, composer-input, send-button,
// loading-state, streaming-indicator, message-assistant, copy-answer,
// sources-heading, source-card. The probe sends an off-topic gibberish
// question: the run still settles to a `message-assistant` bubble whose
// prose explains nothing was found, while `sources-heading` and
// `source-card` counts stay zero (the untouched extractSources parser
// yields no cards for the URL-free no-results template). A third proof
// re-sends the Buffer question and expects the AC9 2-card contract
// intact, guarding the known-topic gate against over-matching.
//
// The gibberish below deliberately avoids every known-topic stem
// (buffer, geodatabase, export, pdf, georeference, clip, intersect,
// arcpy, arcgis pro, arcmap, toolbox) so only the gate decides the
// branch — no blocklist is involved.

const GIBBERISH = 'zxqwkj purple elephant quantum dance routine 7391';
const BUFFER_QUESTION = 'How do I create a buffer in ArcGIS Pro?';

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

async function expectNoResultsContract(
  assistant: ReturnType<Page['getByTestId']>,
) {
  await expect(assistant).toContainText(
    /no documentation|couldn't find|no results/i,
  );
  await expect(assistant.getByTestId('sources-heading')).toHaveCount(0);
  await expect(assistant.getByTestId('source-card')).toHaveCount(0);
  // The sourceless answer still renders in the normal bubble with its
  // copy control.
  await expect(assistant.getByTestId('copy-answer')).toBeVisible();
}

test.describe('AC16 no-results answer without fabricated source-cards', () => {
  test('static twin: gibberish explains with zero source-cards', async ({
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

    await page.getByTestId('composer-input').fill(GIBBERISH);
    await page.getByTestId('send-button').click();

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expectNoResultsContract(assistant);
    await expect(page.getByTestId('loading-state')).toHaveCount(0);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('nextjs live shell: gibberish explains with zero source-cards', async ({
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

    await page.getByTestId('composer-input').fill(GIBBERISH);
    await page.getByTestId('send-button').click();

    // Settle: the loading branch unmounts once the sourceless answer lands.
    await expect(page.getByTestId('loading-state')).toHaveCount(0, {
      timeout: 30_000,
    });

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant.first()).toBeVisible({ timeout: 30_000 });
    await expectNoResultsContract(assistant.first());

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });

  test('static twin: Buffer question still yields the 2-card contract', async ({
    page,
  }) => {
    test.skip(
      test.info().project.name !== 'static-twin',
      'static-twin project only',
    );
    const errors = await collectConsoleErrors(page);

    await page.goto('/');
    await expect(page.getByTestId('composer')).toBeVisible();

    await page.getByTestId('composer-input').fill(BUFFER_QUESTION);
    await page.getByTestId('send-button').click();

    const assistant = page.getByTestId('message-assistant');
    await expect(assistant).toBeVisible({ timeout: 15_000 });
    await expect(assistant).toContainText('illustrative example');
    await expect(assistant.getByTestId('sources-heading')).toBeVisible();
    await expect(assistant.getByTestId('source-card')).toHaveCount(2);

    expect(errors, `console errors: ${errors.join('\n')}`).toEqual([]);
  });
});
