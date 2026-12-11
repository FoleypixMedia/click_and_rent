# Supabase auth setup

Configuration for the email/password auth feature (ticket #7). The decisions
behind it are in [ADR-0001](adr/0001-email-password-with-server-side-sessions.md),
[ADR-0002](adr/0002-password-reset-single-use-tokens.md) and
[ADR-0003](adr/0003-email-delivery-via-resend.md).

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

These settings live in the Supabase dashboard, not in the repo, because the
SMTP password is a credential. Set them once per project.

### 1. Email confirmation off

Dashboard → **Authentication → Providers → Email**:

- **Confirm email**: off. Without this, `signUp` returns `session: null` and the
  user has to click a link before they can sign in.
- Enable email sign-ups.

### 2. SMTP through Resend

Dashboard → **Authentication → SMTP Settings** (custom SMTP):

| Field | Value |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465` (SSL) or `587` (STARTTLS) |
| Username | `resend` |
| Password | the Resend API key (`re_...`) |
| Sender email | an address on a verified Resend domain, e.g. `noreply@example.com` |
| Sender name | `FoleyPix Media` |

The password is the API key exactly as Resend shows it — no surrounding quotes
and **no trailing slash**.

### 3. Verify a sending domain in Resend

<https://resend.com/domains> → **Add domain** → publish the SPF/DKIM records
Resend gives you → wait for **Verified**.

Until a domain is verified, Resend only accepts `onboarding@resend.dev` as the
sender and only delivers to the Resend account owner's address. Password-reset
emails to real customers cannot be delivered in that state.

### 4. Rate limits

Dashboard → **Authentication → Rate Limits**. Start from the local values:

| Limit | Value |
| --- | --- |
| Emails sent per hour | 30 (the plan and SMTP provider may cap this lower) |
| Sign-ups / sign-ins per 5 minutes (per IP) | 30 |
| Token refreshes per 5 minutes (per IP) | 150 |
| Token verifications per 5 minutes (per IP) | 30 |

Supabase rate limits are the brute-force and spam control; the app intentionally
has no custom lockout (ADR-0001).

### 5. Redirect URLs

Dashboard → **Authentication → URL Configuration**:

- **Site URL**: the deployed origin, e.g. `https://your-app.example.com`.
- **Redirect URLs**:
  - `https://your-app.example.com/**`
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
- `RESEND_API_KEY` is accepted and at least one sending domain is verified.

The API does not expose SMTP credentials or the redirect allowlist, so those two
still need a dashboard look. A non-zero exit means at least one check failed.

## Rotating the Resend key

If the key is exposed, create a new one in Resend, update the SMTP password in
the Supabase dashboard, and update `RESEND_API_KEY` in `.env.local`. Deleting the
old key in Resend invalidates it immediately.
