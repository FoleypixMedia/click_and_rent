# click_and_rent

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Supabase

Supabase is wired up for the App Router with cookie-based sessions via
[`@supabase/ssr`](https://supabase.com/docs/guides/auth/server-side/nextjs).

| File | Purpose |
| --- | --- |
| `src/lib/supabase/client.ts` | Browser client for Client Components |
| `src/lib/supabase/server.ts` | Server client for Server Components, Server Actions and Route Handlers |
| `src/lib/supabase/proxy.ts` | Refreshes the auth session on every request |
| `src/proxy.ts` | Next.js proxy entry point that calls `updateSession` |
| `src/lib/supabase/admin.ts` | Service-role client for server-only admin operations |

Copy `.env.example` to `.env.local` and fill in the project URL, publishable
key, and (for admin operations) the service role key.

Auth settings (email confirmation, Supabase's built-in mailer, rate limits,
redirect URLs) are split between the committed `supabase/config.jsonc` for the
local stack and the hosted project's dashboard. See
[docs/auth-setup.md](docs/auth-setup.md), then run `npm run verify:auth` to check
the hosted project.

> **Good to know:** Cache Components is enabled, so reading the session
> (`cookies()`) in a Server Component must happen behind a `<Suspense>`
> boundary.

## Testing

```bash
npm test        # Vitest, one shot
npm run test:watch
npm run typecheck
```

Supabase integration tests need their own credentials. Copy
`.env.test.example` to `.env.test.local` and point `TEST_SUPABASE_*` at a
**dedicated test project or the local stack** — never the app project, which a
guard rejects. Without those variables the integration suites are skipped with
a warning, and the unit tests still run.

| Command | Purpose |
| --- | --- |
| `npm run supabase:start` / `stop` | Boot or tear down the local Supabase stack (needs Docker) |
| `npm run supabase:status` | Show local stack URLs and keys |
| `npm run supabase:reset` | Re-apply migrations and `supabase/seed.sql` |
| `npm run test:db` | Run the SQL suites in `supabase/tests/` against `TEST_DATABASE_URL` |

`test:db` needs `TEST_DATABASE_URL` (see `.env.test.example`); it talks to
Postgres directly, so no Docker is required. The runner wraps each suite in a
transaction and rolls it back. Pointing `TEST_DATABASE_URL` at the app project
is refused unless `ALLOW_APP_PROJECT_TESTS=1` is set.

To apply migrations to a remote project:

```bash
npx supabase@3.6.0 db push --remote="$TEST_DATABASE_URL" --yes
```

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
