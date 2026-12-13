import { describe, expect, it } from "vitest";
import { parseRecoveryLink } from "./recovery-link";

describe("parseRecoveryLink", () => {
  it("flags Supabase error callbacks in the query or fragment", () => {
    expect(parseRecoveryLink("?error=access_denied", "").kind).toBe("error");
    expect(parseRecoveryLink("", "#error=access_denied").kind).toBe("error");
    expect(parseRecoveryLink("?error_code=otp_expired", "").kind).toBe("error");
  });

  it("recognizes a PKCE token_hash recovery link", () => {
    expect(parseRecoveryLink("?token_hash=abc123&type=recovery", "")).toEqual({
      kind: "token_hash",
      tokenHash: "abc123",
    });
  });

  it("recognizes an implicit fragment session", () => {
    expect(
      parseRecoveryLink(
        "",
        "#access_token=atok&token_type=recovery&refresh_token=rtok",
      ),
    ).toEqual({
      kind: "session",
      accessToken: "atok",
      refreshToken: "rtok",
    });
  });

  it("recognizes a PKCE code in the query", () => {
    expect(parseRecoveryLink("?code=code123", "")).toEqual({ kind: "code" });
  });

  it("returns none for an ordinary page", () => {
    expect(parseRecoveryLink("/", "/")).toEqual({ kind: "none" });
  });
});