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

        <ThemeToggle />
      </div>
    </header>
  );
}
