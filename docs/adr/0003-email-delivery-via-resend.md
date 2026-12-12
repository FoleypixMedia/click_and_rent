# ADR-0003: Email delivery via Resend (custom SMTP in Supabase)

## Status
Superseded by [ADR-0004](0004-email-delivery-via-supabase-mailer.md) (2026-12-12).
Kept for history: no verified sending domain is available, so custom SMTP was
not enabled.

## Context
Supabase Auth sends confirmation and password-reset emails over SMTP. We want Resend to handle transactional email.

## Decision
- Configure **Resend as the custom SMTP provider** in the Supabase Auth dashboard (host, port, username, password, from address). Credentials live in the Supabase dashboard, never in the app repo.
- **App code never calls Resend directly.** It triggers Supabase email sends (e.g. `resetPasswordForEmail`) and Supabase does the SMTP delivery.
- For local development, use Supabase's bundled mail catcher (inbucket/Mailpit) to inspect emails instead of Resend.
- The Resend API key / SMTP password must never be committed or pasted into chat.

## Consequences
- Single email path through Supabase; the app stays provider-agnostic.
- Requires domain verification in Resend and SMTP configuration in Supabase.
- Free tier (3,000 emails/month) is sufficient to start.

## Alternatives considered
- Direct Resend SDK calls from app code: rejected — bypasses Supabase's auth email flow.
- Google SMTP: rejected — 2FA + App Passwords, stricter limits, weaker transactional deliverability.
