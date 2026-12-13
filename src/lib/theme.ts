export type Theme = "light" | "dark";

/** localStorage key holding the user's explicit choice. */
export const THEME_STORAGE_KEY = "foleypix-theme";

/** Class applied to <html> while the dark theme is active. */
export const DARK_CLASS = "dark";

type ReadableStorage = Pick<Storage, "getItem">;
type WritableStorage = Pick<Storage, "setItem">;

/** The parts of <html> that theming touches — structural so tests can fake it. */
type ThemeRoot = {
  classList: {
    toggle(name: string, force?: boolean): void;
    contains(name: string): boolean;
  };
  style: { colorScheme: string };
};

export function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark";
}

/** An explicit choice wins; otherwise follow the system preference. */
export function resolveTheme(stored: string | null, prefersDark: boolean): Theme {
  if (isTheme(stored)) {
    return stored;
  }
  return prefersDark ? "dark" : "light";
}

/** Reads the stored choice; returns null when absent, invalid, or blocked. */
export function readStoredTheme(storage: ReadableStorage): Theme | null {
  try {
    const stored = storage.getItem(THEME_STORAGE_KEY);
    return isTheme(stored) ? stored : null;
  } catch {
    // Storage can be blocked (private mode, policy). Fall back to the OS.
    return null;
  }
}

/** Persists the choice. Never throws: the theme still applies for this visit. */
export function writeStoredTheme(storage: WritableStorage, theme: Theme): void {
  try {
    storage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore: a blocked store only costs persistence across visits.
  }
}

/** The theme currently applied to <html>. */
export function readThemeFromRoot(root: Pick<ThemeRoot, "classList">): Theme {
  return root.classList.contains(DARK_CLASS) ? "dark" : "light";
}

/** Applies a theme to <html>: class for Tailwind, color-scheme for native UI. */
export function applyTheme(root: ThemeRoot, theme: Theme): void {
  root.classList.toggle(DARK_CLASS, theme === "dark");
  root.style.colorScheme = theme;
}

/**
 * Inline script for the root layout's <head>. Runs before first paint so a
 * dark-theme visitor never sees a white flash. Kept honest by
 * `theme.script.test.ts`, which executes it against a fake DOM.
 */
export const themeInitScript = `(function(){try{var s=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle(${JSON.stringify(
  DARK_CLASS,
)},d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
