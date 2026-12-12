# ADR-0002: Password reset via Supabase Auth

## Status
Accepted (2026-12-11; amended)

## Context
The sign-in page needs a "Forgot password?" path. Supabase Auth provides `resetPasswordForEmail()` and `updateUser({ password })`.

## Decision
- **Request reset:** `resetPasswordForEmail(email, { redirectTo: <app>/auth/reset-password })`. Always return the same generic success response, regardless of whether the email exists (no account enumeration).
- **Reset page:** the recovery session is exchanged, then `updateUser({ password })` sets the new password (minimum 8 characters). After a successful reset, sign out other sessions.
- **Token lifecycle:** generation, storage, expiry, and single-use semantics are handled by Supabase. No custom `password_resets` table.

## Consequences
- One less table; reset security delegated to Supabase.
- Requires email delivery (see ADR-0004).
- Reset expiry is governed by Supabase project settings.

## Alternatives considered
- Custom reset-token table: rejected — duplicates Supabase Auth.
