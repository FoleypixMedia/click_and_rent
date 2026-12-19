# Supabase auth setup

Configuration for the email/password auth feature (ticket #7). The decisions
behind it are in [ADR-0001](adr/0001-email-password-with-server-side-sessions.md),
[ADR-0002](adr/0002-password-reset-single-use-tokens.md) and
[ADR-0004](adr/0004-email-delivery-via-supabase-mailer.md).

There are two places to configure, and they do not share settings:

| Where | Read by | Configured in |
| --- | --- | --- |
| Local stack | `npm run supabase:start` | `supabase/config.jsonc` (committed) |
| Hosted project | the deployed app | Supabase dashboard (not in the repo) |

## Local development

`supabase/config.jsonc` already sets:

- `auth.email.enable_confirmations: false` — sign-up returns a session
  immediately.
- `auth.minimum_password_length: 8` — matches ADR-0002.
- `auth.site_url` and `additional_redirect_urls` for `http://localhost:3000`,
  including `/auth/reset-password`.
- Rate limits: 30 emails/hour, 30 sign-up/sign-in attempts per 5 minutes,
  150 token refreshes per 5 minutes, 30 token verifications per 5 minutes.
- `auth.email.max_frequency: "60s"` — minimum gap between auth emails to the
  same address. Lower it temporarily while iterating on the reset flow.

SMTP is deliberately **off** locally. Emails are captured by the bundled mail
catcher instead:

```bash
npm run supabase:start     # needs Docker
# then open the mail catcher
# http://127.0.0.1:54324
```

Validate the file after editing:

```bash
npx supabase@3.6.0 config validate
```

## Hosted project

These settings live in the Supabase dashboard, not in the repo.

### 1. Email confirmation off

Dashboard → **Authentication → Providers → Email**:

- **Confirm email**: off. Without this, `signUp` returns `session: null` and the
  user has to click a link before they can sign in.
- Enable email sign-ups.

### 2. Email delivery — Supabase's built-in mailer

No custom SMTP is configured (ADR-0004): the project does not own a verified
sending domain, and Resend cannot deliver to customers without one. Password-reset
emails are sent by Supabase's own mailer.

Dashboard → **Authentication → Email Templates**:

- Check the **Reset password** template.
- The link must resolve to `<origin>/auth/reset-password` (ADR-0002). With the
  default `{{ .ConfirmationURL }}` this works as long as the Site URL and
  redirect allowlist below are correct.

Optional polish:

- Set the sender name under **Authentication → SMTP Settings → Sender name**
  without enabling custom SMTP, if the dashboard offers it for the built-in
  mailer.
- Built-in email is only delivered to organization team addresses, is limited
  to 2 emails/hour on every plan, and is more likely to land in spam than a
  dedicated provider. It is suitable for setup and testing, not customer-facing
  authentication. Supabase recommends custom SMTP or a Send Email hook for
  production.

#### Later: switching to a custom domain

Once a domain can be verified, load
[ADR-0003](adr/0003-email-delivery-via-resend.md) for the Resend SMTP mapping
(host `smtp.resend.com`, port `465`/`587`, username `resend`, password = API key,
sender on the verified domain). It is a dashboard-only change; no app code
depends on the provider.

### 3. Rate limits

Dashboard → **Authentication → Rate Limits**. Start from the local values:

| Limit | Value |
| --- | --- |
| Emails sent per hour | 30 for custom SMTP/dashboard setup; built-in mailer remains at 2/hour |
| Sign-ups / sign-ins per 5 minutes (per IP) | 30 |
| Token refreshes per 5 minutes (per IP) | 150 |
| Token verifications per 5 minutes (per IP) | 30 |

Supabase rate limits are the brute-force and spam control; the app intentionally
has no custom lockout (ADR-0001).

### 4. Redirect URLs

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: `https://clickandrent-one.vercel.app`.
- **Redirect URLs**:
  - `https://clickandrent-one.vercel.app/**`
  - `http://localhost:3000/**` (so local development can exercise the same
    flows)

The reset flow sends users to `<origin>/auth/reset-password` (ADR-0002), which
the `/**` patterns cover.

## Verify

```bash
npm run verify:auth
```

Reads `.env.local` and checks, without changing anything:

- the hosted project has the email provider on, sign-ups open, and email
  confirmation off (the settings endpoint's `mailer_autoconfirm` flag);
- the password-reset endpoint accepts a request for an unknown address (a `200`
  with no email sent, so it never consumes the email rate limit).

The API does not expose SMTP settings, templates, or the redirect allowlist, so
those still need a dashboard look. A non-zero exit means at least one check
failed.

Delivery itself cannot be verified without an inbox. To confirm the full reset
flow, request a reset for a real address you control, open the email, follow the
link to `/auth/reset-password`, and set a new password.

### Troubleshooting: reset link points at localhost

If the emailed link contains `redirect_to=http://localhost:3000` (or ignores the
production `redirectTo` passed by the app), the hosted project's **Site URL** is
still the local default. GoTrue falls back to it when the requested redirect is
not allowlisted.

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: `https://clickandrent-one.vercel.app`
- **Redirect URLs**: add `https://clickandrent-one.vercel.app/**` (keep
  `http://localhost:3000/**` for local work)

Then request another reset and check that the link's `redirect_to` is
`https://clickandrent-one.vercel.app/auth/reset-password`.

### Troubleshooting: 500 "Error sending recovery email"

If `POST /auth/v1/recover` returns `500 unexpected_failure` with the message
**Error sending recovery email**, the project still has custom SMTP enabled and
the provider is rejecting the message — typically a sender on an unverified
Resend domain (ADR-0003 → ADR-0004). Supabase surfaces provider failures as 500,
not 4xx.

Dashboard → **Authentication → SMTP Settings** → turn **Enable custom SMTP**
off, so the built-in mailer is used. Retry the reset afterwards. A rate-limit
problem returns `429` instead, not `500`.

## Removing Resend

`RESEND_API_KEY` is no longer used (ADR-0004). If it is still in `.env.local`,
delete the line; also revoke the key at <https://resend.com/api-keys> so the old
credential cannot be reused.
