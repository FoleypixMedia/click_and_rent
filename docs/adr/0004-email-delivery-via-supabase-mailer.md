# ADR-0004: Email delivery via Supabase's native mailer

## Status
Accepted (2026-12-12). Supersedes [ADR-0003](0003-email-delivery-via-resend.md).

## Context
Supabase Auth sends password-reset emails. ADR-0003 chose Resend as the custom
SMTP provider, but Resend only delivers from a **verified sending domain**, and
this project does not own one. The `foleypix.com` domain is no longer on the
Resend account and cannot be purchased right now. Without a verified domain,
Resend restricts the sender to `onboarding@resend.dev` and delivery to the
account owner, so password resets for real customers would silently fail.

Supabase Auth ships with a built-in mailer that needs no domain or credentials.

## Decision
- **Use Supabase's built-in email delivery for the hosted project as a
  temporary setup.** Do not set custom SMTP for now.
- **App code never calls an email provider directly.** It triggers Supabase
  sends (`resetPasswordForEmail`, sign-up confirmations when enabled) and
  Supabase delivers the message.
- Local development keeps the bundled mail catcher (Mailpit at
  `127.0.0.1:54324`); no SMTP is configured in `supabase/config.jsonc`.
- Email templates are edited in the Supabase dashboard (Authentication → Email
  Templates) and point at `<origin>/auth/reset-password` per ADR-0002.
- No provider keys live in the repo. `RESEND_API_KEY` is no longer read by the
  app or by `npm run verify:auth`.
- Revisit this decision if a domain is acquired: switching to Resend (or
  another SMTP provider) is a dashboard-only change, and ADR-0003's SMTP
  mapping still applies at that point.

## Consequences
- Password reset can be tested for organization team members, but the built-in
  mailer refuses addresses outside that team. It is not a working customer
  delivery solution.
- Deliverability is weaker than a dedicated provider: mail comes from Supabase's
  shared sender, can land in spam, and is subject to the built-in mailer's
  2-emails-per-hour limit on every plan. The app shows a neutral "if that
  address exists, a link is on its way" response, so users are not told whether
  delivery succeeded.
- Supabase's default templates are generic until customized in the dashboard.
- A production domain with SPF/DKIM remains a follow-up before launch at scale.

## Alternatives considered
- **Resend custom SMTP (ADR-0003):** rejected for now — requires a verified
  domain the project does not have.
- **Direct Resend SDK calls from app code:** rejected — bypasses Supabase's
  auth email flow and token handling.
- **Other SMTP providers (SES, Postmark, Mailgun):** same domain-verification
  blocker as Resend.
