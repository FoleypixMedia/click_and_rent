/**
 * Safe internal post-auth redirect paths.
 *
 * Only same-origin paths beginning with a single `/` are accepted; protocol
 * relative URLs, backslashes, control characters, and auth pages (which would
 * loop) are rejected.
 */
const INTERNAL_ORIGIN = "https://foleypix.invalid";

export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return null;
  }
  if (/[\\\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed, INTERNAL_ORIGIN);
  } catch {
    return null;
  }

  if (url.origin !== INTERNAL_ORIGIN) return null;
  if (url.pathname.startsWith("/auth")) return null;

  return `${url.pathname}${url.search}${url.hash}`;
}

export function signInHref(next?: string | null): string {
  const safe = safeNextPath(next);
  return safe
    ? `/auth/sign-in?next=${encodeURIComponent(safe)}`
    : "/auth/sign-in";
}

export function registerHref(next?: string | null): string {
  const safe = safeNextPath(next);
  return safe
    ? `/auth/register?next=${encodeURIComponent(safe)}`
    : "/auth/register";
}
