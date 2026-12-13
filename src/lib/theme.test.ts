import { describe, expect, it } from "vitest";
import {
  applyTheme,
  DARK_CLASS,
  readStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  writeStoredTheme,
} from "./theme";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    getItem: (key: string) => data[key] ?? null,
    setItem: (key: string, value: string) => {
      data[key] = value;
    },
  };
}

function fakeRoot() {
  const classes = new Set<string>();
  return {
    classList: {
      toggle(name: string, force?: boolean) {
        if (force) classes.add(name);
        else classes.delete(name);
      },
      contains: (name: string) => classes.has(name),
    },
    style: { colorScheme: "" },
  };
}

describe("resolveTheme", () => {
  it("uses an explicit stored choice", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("falls back to the system preference", () => {
    expect(resolveTheme(null, true)).toBe("dark");
    expect(resolveTheme(null, false)).toBe("light");
  });

  it("ignores an unrecognised stored value", () => {
    expect(resolveTheme("purple", true)).toBe("dark");
    expect(resolveTheme("", false)).toBe("light");
  });
});

describe("readStoredTheme / writeStoredTheme", () => {
  it("round-trips a theme", () => {
    const storage = fakeStorage();
    writeStoredTheme(storage, "dark");
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(readStoredTheme(storage)).toBe("dark");
  });

  it("returns null for missing or invalid values", () => {
    expect(readStoredTheme(fakeStorage())).toBeNull();
    expect(readStoredTheme(fakeStorage({ [THEME_STORAGE_KEY]: "sepia" }))).toBeNull();
  });
});

describe("applyTheme", () => {
  it("adds the dark class and sets color-scheme for dark", () => {
    const root = fakeRoot();
    applyTheme(root, "dark");
    expect(root.classList.contains(DARK_CLASS)).toBe(true);
    expect(root.style.colorScheme).toBe("dark");
  });

  it("removes the dark class for light", () => {
    const root = fakeRoot();
    applyTheme(root, "dark");
    applyTheme(root, "light");
    expect(root.classList.contains(DARK_CLASS)).toBe(false);
    expect(root.style.colorScheme).toBe("light");
  });
});
