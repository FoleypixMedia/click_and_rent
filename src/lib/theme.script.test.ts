import { describe, expect, it } from "vitest";
import { themeInitScript } from "./theme";

/**
 * Executes the real init script against a fake DOM. This is the guard against
 * the string drifting away from `resolveTheme`.
 */
function runInitScript(
  options: { stored?: string | null; prefersDark?: boolean; storageError?: boolean } = {},
) {
  const classes = new Set<string>();
  const classList = {
    toggle(name: string, force?: boolean) {
      if (force) classes.add(name);
      else classes.delete(name);
    },
    contains: (name: string) => classes.has(name),
  };

  const documentElement = { classList, style: { colorScheme: "" } };

  new Function("window", "document", "localStorage", themeInitScript)(
    { matchMedia: () => ({ matches: options.prefersDark ?? false }) },
    { documentElement },
    {
      getItem: () => {
        if (options.storageError) throw new Error("blocked");
        return options.stored ?? null;
      },
    },
  );

  return { classes, colorScheme: documentElement.style.colorScheme };
}

describe("theme init script", () => {
  it("applies a stored dark choice", () => {
    const result = runInitScript({ stored: "dark", prefersDark: false });
    expect(result.classes.has("dark")).toBe(true);
    expect(result.colorScheme).toBe("dark");
  });

  it("applies a stored light choice even when the OS prefers dark", () => {
    const result = runInitScript({ stored: "light", prefersDark: true });
    expect(result.classes.has("dark")).toBe(false);
    expect(result.colorScheme).toBe("light");
  });

  it("follows the OS when nothing is stored", () => {
    expect(runInitScript({ stored: null, prefersDark: true }).classes.has("dark")).toBe(true);
    expect(runInitScript({ stored: null, prefersDark: false }).classes.has("dark")).toBe(false);
  });

  it("ignores an unrecognised stored value", () => {
    const result = runInitScript({ stored: "purple", prefersDark: true });
    expect(result.classes.has("dark")).toBe(true);
  });

  it("survives blocked storage", () => {
    const result = runInitScript({ storageError: true, prefersDark: true });
    expect(result.classes.has("dark")).toBe(false);
  });
});
