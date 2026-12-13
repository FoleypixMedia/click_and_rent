# ADR-0001: Email/password authentication with Supabase Auth

## Status
Accepted (2026-12-11; amended from the initial hand-rolled design)

## Context
The repo already wires Supabase Auth through `@supabase/ssr`: browser and server clients, a proxy that refreshes the session on every request, and a service-role admin client. The original ERD tables (`AUTH_USERS`, `PROFILES`, sessions, password resets) therefore map onto Supabase-managed auth rather than bespoke tables.

## Decision
- **Identity provider: Supabase Auth (GoTrue).** `auth.users` is authoritative; Supabase stores the bcrypt password hash internally. There is no custom password column.
- **App profile: `public.profiles`** — `full_name` (required), `phone` (optional), `role`, timestamps; FK to `auth.users.id`. Created by a DB trigger on `auth.users` insert so every user has a profile.
- **Display fields mirrored into auth metadata.** After a profile save, `full_name` and `phone` are copied into `auth.users.raw_user_meta_data` so the header can greet the user from the JWT without an extra query. `public.profiles` remains the source of truth; the metadata copy is a cache refreshed on save.
- **Email/password only.** Emails normalized to lowercase.
- **Email confirmation disabled** in Supabase Auth, so sign-up returns a session and the user is auto-logged-in.
- **Sessions:** Supabase JWT access + refresh tokens in cookies, refreshed on every request by the proxy. Sign-out-everywhere uses `signOut({ scope: "global" })`.
- **Password change:** re-authenticate with the current password, then `updateUser({ password })`, then sign out other sessions.
- **Concurrency cap: none.** We do not enforce a maximum number of concurrent sessions; Supabase manages sessions. (Dropped from the initial 5-session design.)
- **Lockout:** delegated to Supabase's configurable auth rate limits; no custom failed-attempt table.

## Consequences
- Inherits Supabase's auth security, email templates, and rate limiting; less custom code.
- Revocation is immediate via global sign-out.
- The design depends on Supabase dashboard configuration (email confirm, SMTP, rate limits) — documented in `docs/agents` and the ADRs.
- No hard per-user concurrent-session cap.
- Role changes are mirrored in both directions between `public.profiles.role` and `auth.users.raw_app_meta_data.role` (profile ⇄ app_metadata triggers), so neither copy can go stale.
- RLS admin checks call `public.is_admin()`, which reads `profiles.role` rather than the JWT, so a promotion or demotion applies immediately — tokens issued earlier are not trusted for authorization.

## Alternatives considered
- Hand-rolled sessions table + bcrypt: rejected — duplicates Supabase Auth and conflicts with the wired stack.
