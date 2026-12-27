import { describe, expect, it } from "vitest";
import {
  registerHref,
  safeNextPath,
  signInHref,
} from "@/lib/auth/next";

describe("safeNextPath", () => {
  it("accepts safe internal paths with query and hash", () => {
    expect(safeNextPath("/cart")).toBe("/cart");
    expect(safeNextPath("  /cart?from=review#summary  ")).toBe(
      "/cart?from=review#summary",
    );
    expect(safeNextPath("/bookings/CR-AB12-CD34?submitted=1")).toBe(
      "/bookings/CR-AB12-CD34?submitted=1",
    );
  });

  it("rejects external, protocol-relative, and malformed destinations", () => {
    expect(safeNextPath("https://evil.example")).toBeNull();
    expect(safeNextPath("//evil.example/path")).toBeNull();
    expect(safeNextPath("/\\evil.example")).toBeNull();
    expect(safeNextPath("cart")).toBeNull();
    expect(safeNextPath("")).toBeNull();
    expect(safeNextPath("   ")).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(42)).toBeNull();
    expect(safeNextPath("/cart\nnext")).toBeNull();
    expect(safeNextPath("/cart\u0000")).toBeNull();
  });

  it("rejects auth routes to avoid redirect loops", () => {
    expect(safeNextPath("/auth/sign-in")).toBeNull();
    expect(safeNextPath("/auth/register?next=%2Fcart")).toBeNull();
  });
});

describe("auth href helpers", () => {
  it("encodes a safe next path into sign-in and register links", () => {
    expect(signInHref("/cart")).toBe("/auth/sign-in?next=%2Fcart");
    expect(signInHref("/cart?foo=bar")).toBe(
      "/auth/sign-in?next=%2Fcart%3Ffoo%3Dbar",
    );
    expect(registerHref("/bookings/CR-AB12-CD34")).toBe(
      "/auth/register?next=%2Fbookings%2FCR-AB12-CD34",
    );
  });

  it("omits invalid next destinations", () => {
    expect(signInHref("https://evil.example")).toBe("/auth/sign-in");
    expect(signInHref(null)).toBe("/auth/sign-in");
    expect(registerHref(undefined)).toBe("/auth/register");
  });
});
