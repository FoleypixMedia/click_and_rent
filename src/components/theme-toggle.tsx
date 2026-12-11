"use client";

import { useEffect } from "react";
import {
  applyTheme,
  DARK_CLASS,
  readStoredTheme,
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
 * Both icons are rendered and toggled with CSS so the markup is identical on
 * the server and after hydration.
 */
export function ThemeToggle() {
  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");

    // Only follow the OS while the visitor has not made an explicit choice.
    function onChange(event: MediaQueryListEvent) {
      if (readStoredTheme(localStorage) === null) {
        applyTheme(document.documentElement, resolveTheme(null, event.matches));
      }
    }

    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  function toggle() {
    const isDark = document.documentElement.classList.contains(DARK_CLASS);
    const next = isDark ? "light" : "dark";

    applyTheme(document.documentElement, next);
    writeStoredTheme(localStorage, next);
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Toggle color theme"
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
