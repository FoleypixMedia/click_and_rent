import { describe, expect, it } from "vitest";
import { isDeletionConfirmed } from "@/lib/account/delete-confirmation";

describe("isDeletionConfirmed", () => {
  it("accepts the exact account email", () => {
    expect(
      isDeletionConfirmed("jane@example.com", "jane@example.com"),
    ).toBe(true);
  });

  it("ignores surrounding whitespace", () => {
    expect(
      isDeletionConfirmed("jane@example.com", "  jane@example.com  "),
    ).toBe(true);
  });

  it("treats the email case-insensitively", () => {
    expect(
      isDeletionConfirmed("Jane@Example.com", "jane@example.COM"),
    ).toBe(true);
  });

  it("rejects a different email", () => {
    expect(
      isDeletionConfirmed("jane@example.com", "john@example.com"),
    ).toBe(false);
  });

  it("rejects an empty confirmation", () => {
    expect(isDeletionConfirmed("jane@example.com", "   ")).toBe(false);
  });

  it("rejects a generic confirmation word", () => {
    expect(isDeletionConfirmed("jane@example.com", "DELETE")).toBe(false);
  });

  it("never confirms when the account email is empty", () => {
    expect(isDeletionConfirmed("", "")).toBe(false);
  });
});
