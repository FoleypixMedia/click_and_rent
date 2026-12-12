import Link from "next/link";
import { BrandLockup } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";

export type HeaderUser = {
  name: string;
  email: string;
  role: "customer" | "admin";
};

const NAV_ITEMS = [
  { label: "Home", href: "/", match: "/" },
  { label: "Equipments", href: "/equipment", match: "/equipment" },
  { label: "Services", href: "/#services", match: "/services" },
  { label: "Packages", href: "/#packages", match: "/packages" },
  { label: "About", href: "/#about", match: "/about" },
];

function BagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M6 2 4 6v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6l-2-4Z" />
      <path d="M4 6h16" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

export function SiteHeader({
  current = "/",
  user = null,
}: {
  current?: string;
  user?: HeaderUser | null;
}) {
  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1600px] items-center justify-between gap-6 px-6">
        <BrandLockup />

        <nav
          aria-label="Main"
          className="hidden items-center gap-9 text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase md:flex"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.match === current;
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative transition-colors hover:text-foreground ${
                  active
                    ? "text-foreground after:absolute after:-bottom-1.5 after:left-0 after:h-px after:w-full after:bg-foreground"
                    : ""
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <ThemeToggle />

          <Link
            href="/cart"
            className="hidden h-10 items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:flex"
          >
            <BagIcon />
            Cart
          </Link>

          {user ? (
            <UserMenu user={user} />
          ) : (
            <>
              <Link
                href="/auth/sign-in"
                className="flex h-10 items-center rounded-xl border border-border bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                Sign In
              </Link>
              <Link
                href="/auth/register"
                className="flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Register
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
