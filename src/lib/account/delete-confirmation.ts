/**
 * Confirmation rule for deleting an account.
 *
 * Typing the account email is deliberately harder to do by accident than a
 * generic "DELETE" phrase, and it forces the person to read which account is
 * about to be removed. Matching is trimmed and case-insensitive so mobile
 * autocapitalisation or a stray space does not block a deliberate action.
 */
export function isDeletionConfirmed(
  email: string,
  confirmation: string,
): boolean {
  const expected = email.trim().toLowerCase();
  const typed = confirmation.trim().toLowerCase();

  return expected.length > 0 && typed === expected;
}
