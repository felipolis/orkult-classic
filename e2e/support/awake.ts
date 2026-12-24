import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Waits until React answers for the element. A page shows before that, and a click or a text
 * given too early is lost, which a person sees and does again, but a test does not.
 */
export async function awake(element: Locator): Promise<void> {
  await expect
    .poll(() =>
      element.evaluate((node) => Object.keys(node).some((key) => key.startsWith('__reactProps$'))),
    )
    .toBe(true);
}

/** Opens the address, lets the person act before any script arrives, and only then wakes the page. */
export async function beforeAwake(
  page: Page,
  address: string,
  act: () => Promise<void>,
): Promise<void> {
  const scripts = '**/_next/static/**/*.js*';
  const arrive = Promise.withResolvers<void>();
  await page.route(scripts, async (route) => {
    await arrive.promise;
    await route.continue();
  });
  await page.goto(address, { waitUntil: 'commit' });
  await act();
  arrive.resolve();
  await page.waitForLoadState();
  await page.unroute(scripts);
}
