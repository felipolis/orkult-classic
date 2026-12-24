import { expect, type Locator } from '@playwright/test';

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
