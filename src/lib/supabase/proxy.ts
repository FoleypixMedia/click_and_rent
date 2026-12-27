import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

function redirectWithCookies(
  url: URL,
  response: NextResponse,
): NextResponse {
  const redirect = NextResponse.redirect(url);
  response.cookies
    .getAll()
    .forEach(({ name, value, ...options }) =>
      redirect.cookies.set(name, value, options),
    );
  return redirect;
}

/**
 * Refreshes the Supabase auth session and keeps the auth cookies in sync
 * between the request, Server Components and the browser.
 *
 * Also gates the admin workspace: anonymous visitors go to sign-in and
 * signed-in non-admins go back to the catalogue. Doing the check here means
 * the dashboard shell is never streamed to an unauthorised visitor.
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
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims ?? null;

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isProtectedRoute =
    isAdminRoute ||
    pathname === "/account" ||
    pathname === "/bookings" ||
    pathname.startsWith("/bookings/");

  if (isProtectedRoute && !claims) {
    return redirectWithCookies(
      new URL("/auth/sign-in", request.url),
      supabaseResponse,
    );
  }

  if (isAdminRoute) {
    const appMetadata = (claims?.app_metadata ?? {}) as { role?: unknown };
    if (appMetadata.role !== "admin") {
      return redirectWithCookies(
        new URL("/equipment", request.url),
        supabaseResponse,
      );
    }
  }

  return supabaseResponse;
}
