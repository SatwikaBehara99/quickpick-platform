import { expect, Page, test } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.QP_SCREENSHOT_DIR ||
  path.resolve(__dirname, '../test-results/screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function setTheme(page: Page, target: 'light' | 'dark') {
  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains('dark'),
  );
  if ((target === 'dark' && !isDark) || (target === 'light' && isDark)) {
    await page.getByTestId('theme-toggle').click();
  }
  await expect
    .poll(async () =>
      page.evaluate(() => document.documentElement.classList.contains('dark')),
    )
    .toBe(target === 'dark');
  await page.waitForTimeout(260);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const overflow = await page.evaluate(() => {
    return document.documentElement.scrollWidth > window.innerWidth;
  });
  expect(overflow, `Horizontal overflow on ${label}`).toBe(false);
}

test.describe('Quick Pick Gemini AI Smart Search QA', () => {
  test('natural-language search, catalog matching, fallback UX, clarification, mocked Gemini state, and Light/Dark themes', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res) => {
      if (res.status() >= 400) failedResponses.push(`${res.status()} ${res.url()}`);
    });

    // 1. Search from landing page with natural-language quantity query -> real catalog matches
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'What are you looking for today?' }),
    ).toBeVisible();
    await expect(page.getByTestId('city-select')).toHaveValue('vizianagaram');
    await expect(page.getByText('Merchant Portal')).toHaveCount(0);
    await expect(page.getByText('Admin Console')).toHaveCount(0);

    // Search listed Vizianagaram bakery before switching to Bengaluru inventory assertions
    await page.getByTestId('natural-search-input').fill('Find a bakery in Vizianagaram');
    await page.getByTestId('natural-search-submit').click();
    await page.waitForURL('**/customer?q=*');
    await expect(page.getByTestId('shop-card-shop-vzm-paidithalli-bakery')).toBeVisible();

    await page.getByTestId('city-select').selectOption('bengaluru');
    await page.getByTestId('natural-search-input').fill('I want 2 sourdough loaves');
    await page.getByTestId('natural-search-submit').click();

    await page.waitForURL('**/customer?q=*');
    await expect(page.getByTestId('search-intent-preview')).toContainText('Item: sourdough');
    await expect(page.getByTestId('search-intent-preview')).toContainText('Qty: 2');
    await expect(page.getByTestId('smart-matched-products')).toContainText(
      'Country Sourdough Boule',
    );
    await expect(page.getByTestId('smart-matched-products')).toContainText('₹220');
    await expect(page.getByTestId('shop-card-shop-hearth-crumb')).toBeVisible();

    await setTheme(page, 'light');
    await assertNoHorizontalOverflow(page, 'ai search light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'ai-search-results-light.png'),
      fullPage: true,
    });

    await setTheme(page, 'dark');
    await assertNoHorizontalOverflow(page, 'ai search dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'ai-search-results-dark.png'),
      fullPage: true,
    });

    // 2. Unlisted city clarification without fabricated results
    await page.getByTestId('natural-search-input').fill('Find a bakery in Kochi');
    await page.getByTestId('natural-search-submit').click();
    await expect(page.getByTestId('ai-clarification-box')).toContainText('Kochi');
    await expect(page.getByText('No matching nearby shops')).toBeVisible();
    await setTheme(page, 'light');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'ai-search-clarification-light.png'),
      fullPage: true,
    });

    // 3. Verify simulated active Gemini AI response rendering in UI cleanly
    await page.route('**/api/ai/smart-search', async (route) => {
      const realResponse = await route.fetch();
      const body = (await realResponse.json()) as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...body,
          source: 'gemini',
          aiAvailable: true,
          notice: null,
          model: 'gemini-2.5-flash',
        }),
      });
    });

    await page
      .getByTestId('natural-search-input')
      .fill('I need fresh milk for tomorrow morning.');
    await page.getByTestId('natural-search-submit').click();

    await expect(page.getByTestId('search-intent-preview')).toContainText(
      'Gemini · gemini-2.5-flash',
    );
    await expect(page.getByTestId('search-intent-preview')).toContainText(
      /Pickup: Tomorrow Morning/i,
    );
    await expect(page.getByTestId('smart-matched-products')).toContainText(
      'A2 Glass-Bottle Milk',
    );

    await page.unroute('**/api/ai/smart-search');

    // 3b. Configurable 3 km vs 5 km nearby radius filtering (GreenBasket is ~4.8 km from Bengaluru center) & same-shop multi-product search
    await page.getByTestId('radius-pill-3').click();
    await expect(page.getByTestId('shop-card-shop-greenbasket')).toHaveCount(0);
    await page.getByTestId('radius-pill-5').click();
    await expect(page.getByTestId('shop-card-shop-greenbasket')).toBeVisible();
    await page.getByTestId('radius-pill-all').click();

    await page
      .getByTestId('natural-search-input')
      .fill('I need sourdough and babka from the same shop');
    await page.getByTestId('natural-search-submit').click();
    await expect(page.getByTestId('shop-card-shop-hearth-crumb')).toContainText(
      'All 2 items in stock (sourdough + babka)',
    );

    // 4. Mobile responsive check
    await setTheme(page, 'dark');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertNoHorizontalOverflow(page, 'ai search mobile dark');
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, 'ai-search-mobile-dark.png'),
      fullPage: true,
    });

    expect(consoleErrors, 'Console errors detected').toEqual([]);
    expect(pageErrors, 'Uncaught page errors detected').toEqual([]);
    expect(failedResponses, 'Failed HTTP responses detected').toEqual([]);
  });
});
