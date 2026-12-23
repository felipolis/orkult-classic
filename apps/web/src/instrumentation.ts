import { readSettings } from '@/server/settings.ts';

/** Runs once when the site starts: with a setting missing, it does not start at all. */
export function register(): void {
  readSettings();
}
