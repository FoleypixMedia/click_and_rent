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

> **Good to know:** Cache Components is enabled, so reading the session
> (`cookies()`) in a Server Component must happen behind a `<Suspense>`
> boundary.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
