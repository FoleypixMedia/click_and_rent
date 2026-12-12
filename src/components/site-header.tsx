import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV_ITEMS = ["Equipments", "Services", "Packages", "About"];

export function SiteHeader({ current = "/" }: { current?: string }) {
  const isHome = current === "/";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-6 px-6">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid size-9 place-items-center bg-primary font-display text-lg leading-none text-primary-foreground">
            F
          </span>
          <span className="font-display text-lg tracking-wide">
            FoleyPix Media
          </span>
        </Link>

        <nav
          aria-label="Main"
          className="hidden items-center gap-8 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground md:flex"
        >
          <Link
            href="/"
            aria-current={isHome ? "page" : undefined}
            className={
              isHome
                ? "text-foreground underline decoration-2 underline-offset-8"
                : "transition-colors hover:text-foreground"
            }
          >
            Home
          </Link>
          {/* Sections arrive with the booking and catalogue features. */}
          {NAV_ITEMS.map((item) => (
            <span key={item} className="cursor-default">
              {item}
            </span>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <ThemeToggle />

          {/* Cart — placeholder until the catalogue feature wires it up. */}
          <Link
            href="/cart"
            aria-label="Cart"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-background px-3 text-foreground hover:bg-accent/10 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
          </Link>

          <Link
            href="/auth/sign-in"
            className="rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent/10 transition-colors"
          >
            Sign In
          </Link>

          <Link
            href="/auth/register"
            className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground hover:bg-accent/90 transition-colors"
          >
            Register
          </Link>
        </div>
      </div>
    </header>
  );
}
