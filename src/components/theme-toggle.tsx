"use client";

import { useLayoutEffect, useSyncExternalStore } from "react";
import {
  applyTheme,
  type Theme,
  readStoredTheme,
  readThemeFromRoot,
  resolveTheme,
  writeStoredTheme,
} from "@/lib/theme";

const THEME_CHANGE_EVENT = "foleypix-theme-change";

function subscribe(onChange: () => void) {
  const query = window.matchMedia("(prefers-color-scheme: dark)");

  // Only follow the OS while the visitor has not made an explicit choice.
  function onSystemChange(event: MediaQueryListEvent) {
    if (readStoredTheme(localStorage) === null) {
      applyTheme(document.documentElement, resolveTheme(null, event.matches));
      onChange();
    }
  }

  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  query.addEventListener("change", onSystemChange);

  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
    query.removeEventListener("change", onSystemChange);
  };
}

function getSnapshot(): Theme {
  return readThemeFromRoot(document.documentElement);
}

/** The server cannot know the visitor's theme; the init script settles it. */
function getServerSnapshot(): Theme | null {
  return null;
}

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
  // The applied theme lives on <html>, written before paint by the init script.
  // Treat the DOM as the source of truth instead of copying it into state.
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // React's dev-mode remount resets <html> to the attributes JSX declares,
  // wiping what the init script set. Re-apply before paint (a no-op in
  // production). See node_modules/next/dist/docs: "Preventing Flash".
  useLayoutEffect(() => {
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const stored = readStoredTheme(localStorage);

    applyTheme(document.documentElement, resolveTheme(stored, systemDark));
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  function toggle() {
    const next: Theme =
      readThemeFromRoot(document.documentElement) === "dark" ? "light" : "dark";

    applyTheme(document.documentElement, next);
    writeStoredTheme(localStorage, next);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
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
