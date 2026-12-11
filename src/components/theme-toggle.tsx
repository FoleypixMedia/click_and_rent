"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import {
  applyTheme,
  type Theme,
  readStoredTheme,
  readThemeFromRoot,
  resolveTheme,
  writeStoredTheme,
} from "@/lib/theme";

function SunIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      className="size-5"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79Z" />
    </svg>
  );
}

/**
 * Switches between light and dark and remembers the choice.
 *
 * Icons are toggled with CSS so the markup is identical on the server and
 * after hydration; `theme` only drives the accessible state.
 */
export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme | null>(null);

  // React's dev-mode remount resets <html> to the attributes JSX declares,
  // wiping what the init script set. Re-apply before paint (a no-op in
  // production). See node_modules/next/dist/docs: "Preventing Flash".
  useLayoutEffect(() => {
    const current = readThemeFromRoot(document.documentElement);
    setTheme(current);
  }, []);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");

    // Only follow the OS while the visitor has not made an explicit choice.
    function onChange(event: MediaQueryListEvent) {
      if (readStoredTheme(localStorage) === null) {
        const next = resolveTheme(null, event.matches);
        applyTheme(document.documentElement, next);
        setTheme(next);
      }
    }

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const next: Theme =
      readThemeFromRoot(document.documentElement) === "dark" ? "light" : "dark";

    applyTheme(document.documentElement, next);
    writeStoredTheme(localStorage, next);
    setTheme(next);
  }

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === null ? undefined : isDark}
      aria-label={
        theme === null
          ? "Toggle color theme"
          : isDark
            ? "Switch to light theme"
            : "Switch to dark theme"
      }
      title="Toggle color theme"
      className="grid size-10 place-items-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className="dark:hidden">
        <MoonIcon />
      </span>
      <span className="hidden dark:block">
        <SunIcon />
      </span>
    </button>
  );
}
