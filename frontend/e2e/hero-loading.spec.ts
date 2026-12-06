import { expect, test } from '@playwright/test';

// PRD 5/7.2 hero type scale + PRD 11 loading copy.
// - Hero: `welcome-heading` computes 40px/44px at 1280px and 32px/38px
//   at 360px in both shells (plain CSS rules, mirrored verbatim).
// - Loading: the `tool-activity` row shows "Researching documentation…"
//   while a run is in flight (initial phase, no partial answer yet).

const QUESTION = 'How do I create a buffer in ArcGIS Pro?';

test.describe('PRD 5/7.2 hero scale', () => {
  for (const project of ['static-twin', 'nextjs-live'] as const) {
    test(`hero computes 40/44 at 1280px (${project})`, async ({ page }) => {
      test.skip(
        test.info().project.name !== project,
        `${project} project only`,
      );
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto('/');
      const heading = page.getByTestId('welcome-heading');
      await expect(heading).toBeVisible();
      const style = await heading.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { size: cs.fontSize, height: cs.lineHeight };
      });
      expect(style.size).toBe('40px');
      expect(style.height).toBe('44px');
    });

    test(`hero computes 32/38 at 360px (${project})`, async ({ page }) => {
      test.skip(
        test.info().project.name !== project,
        `${project} project only`,
      );
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto('/');
      const heading = page.getByTestId('welcome-heading');
      await expect(heading).toBeVisible();
      const style = await heading.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { size: cs.fontSize, height: cs.lineHeight };
      });
      expect(style.size).toBe('32px');
      expect(style.height).toBe('38px');
    });
  }
});

test.describe('PRD 11 Researching loading copy', () => {
  for (const project of ['static-twin', 'nextjs-live'] as const) {
    test(`tool-activity shows Researching during a run (${project})`, async ({
      page,
    }) => {
      test.skip(
        test.info().project.name !== project,
        `${project} project only`,
      );
      await page.goto('/');
      await expect(page.getByTestId('composer-input')).toBeVisible();
      await page.getByTestId('composer-input').fill(QUESTION);
      await page.getByTestId('send-button').click();
      // Initial phase (no partial answer yet) is the Researching copy,
      // owned by exactly one node page-wide.
      await expect(page.getByTestId('tool-activity')).toContainText(
        'Researching documentation…',
      );
      await expect(
        page.getByText('Researching documentation…'),
      ).toHaveCount(1);
    });
  }
});
