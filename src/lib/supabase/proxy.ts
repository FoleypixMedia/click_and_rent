import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the Supabase auth session and keeps the auth cookies in sync
 * between the request, Server Components and the browser.
 *
 * Called from `src/proxy.ts` on every matched request.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims(): the session
  // must be refreshed before the response is generated, otherwise the updated
  // cookies cannot be written back.
  //
  // getClaims() verifies the JWT signature. Never use getSession() here, as it
  // reads the cookie without revalidating it.
  //
  // To gate routes, check the returned claims here and redirect. When
  // returning a different response, copy the refreshed cookies and cache
  // headers onto it first, or the session is lost on the next request.
  await supabase.auth.getClaims();

  return supabaseResponse;
}
