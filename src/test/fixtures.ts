/** Shared test data helpers. */

export const TEST_PASSWORD = "test-password-123";

/** A unique, clearly-test email so parallel runs never collide. */
export function uniqueEmail(prefix = "test"): string {
  const stamp = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}+${stamp}${rand}@example.com`;
}
