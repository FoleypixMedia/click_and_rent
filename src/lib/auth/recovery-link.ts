export type RecoveryLink =
  | { kind: "error" }
  | { kind: "token_hash"; tokenHash: string }
  | { kind: "session"; accessToken: string; refreshToken: string }
  | { kind: "code" }
  | { kind: "none" };

const ERROR_KEYS = ["error", "error_description", "error_code"] as const;

/**
 * Classifies the recovery link a user was sent.
 *
 * Supabase can deliver the recovery token three ways: a PKCE `code` query
 * parameter, a `token_hash` with `type=recovery`, or an implicit fragment
 * carrying `access_token`/`refresh_token`. Recognizing all three keeps the
 * reset page working regardless of the email template or flow settings.
 */
export function parseRecoveryLink(
  search: string,
  hash: string,
): RecoveryLink {
  const params = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));

  const hasError = ERROR_KEYS.some(
    (key) => params.has(key) || hashParams.has(key),
  );
  if (hasError) return { kind: "error" };

  const tokenHash = params.get("token_hash");
  if (tokenHash && params.get("type") === "recovery") {
    return { kind: "token_hash", tokenHash };
  }

  const accessToken = hashParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token");
  if (accessToken && refreshToken) {
    return { kind: "session", accessToken, refreshToken };
  }

  if (params.has("code")) return { kind: "code" };

  return { kind: "none" };
}