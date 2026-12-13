import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { BrandMark } from "@/components/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/auth/sign-out/action";

export const metadata: Metadata = {
  title: "Admin Dashboard",
  robots: { index: false, follow: false },
};

/* ------------------------------------------------------------------ icons */

function Icon({ name, className = "size-4" }: { name: string; className?: string }) {
  const paths: Record<string, ReactNode> = {
    dashboard: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
        <path d="M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2" />
      </>
    ),
    equipment: (
      <>
        <circle cx="7" cy="7" r="4" />
        <circle cx="17" cy="7" r="4" />
        <path d="M7 11v10M17 11v10M3 17h8M13 17h8" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="4" width="14" height="18" rx="2" />
        <path d="M9 2h6v4H9zM9 12h6M9 16h6" />
      </>
    ),
    package: (
      <>
        <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
        <path d="m3 8.5 9 5.5 9-5.5M12 21v-7" />
      </>
    ),
    booking: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
    users: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 21a6.5 6.5 0 0 1 13 0M17 4.5a3.5 3.5 0 0 1 0 7M18 21a6 6 0 0 0-3-5.2" />
      </>
    ),
    card: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <path d="M2 10h20M6 15h4" />
      </>
    ),
    logs: (
      <>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
      </>
    ),
    bell: (
      <>
        <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
        <path d="M13.7 21a2 2 0 0 1-3.4 0" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    ),
    revenue: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M15 9.5c0-1.4-1.3-2.5-3-2.5s-3 1.1-3 2.5 1.3 2.5 3 2.5 3 1.1 3 2.5-1.3 2.5-3 2.5-3-1.1-3-2.5M12 5v14" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="13" rx="2" />
        <path d="M3 10h18M16 15h2" />
      </>
    ),
    layers: (
      <>
        <path d="m12 2 9 5-9 5-9-5 9-5Z" />
        <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
      </>
    ),
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5" />
      </>
    ),
    collapse: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M9 3v18M15 9l-3 3 3 3" />
      </>
    ),
    sliders: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
        <circle cx="9" cy="6" r="2" />
        <circle cx="15" cy="12" r="2" />
        <circle cx="7" cy="18" r="2" />
      </>
    ),
    activity: (
      <>
        <path d="M3 12h4l3 8 4-16 3 8h4" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {paths[name]}
    </svg>
  );
}

/* ------------------------------------------------------------------- data */

const NAV = [
  { label: "Dashboard", icon: "dashboard", active: true, boxed: true },
  { label: "Calendar", icon: "calendar", boxed: true },
  { label: "Equipment", icon: "equipment" },
  { label: "Rental Equipment", icon: "clipboard" },
  { label: "Packages", icon: "package" },
  { label: "Package Booking", icon: "booking" },
  { label: "Users", icon: "users" },
  { label: "Payment Records", icon: "card" },
  { label: "User Activity Logs", icon: "logs" },
  { label: "System Settings", icon: "settings" },
];

const REVENUE = [
  { label: "Wk 1", height: "74%" },
  { label: "Wk 2", height: "7%" },
  { label: "Wk 3", height: "50%" },
  { label: "Wk 4", height: "36%" },
  { label: "Wk 5", height: "94%" },
];

const BREAKDOWN = [
  { label: "Camera", value: "₱86,800", percent: "60%", width: "60%", color: "#c7d2fe" },
  { label: "Audio", value: "₱17,900", percent: "12%", width: "12%", color: "#4ade80" },
  { label: "Lighting", value: "₱16,400", percent: "11%", width: "11%", color: "#fbbf24" },
  { label: "Lens", value: "₱14,000", percent: "10%", width: "10%", color: "#94a3b8" },
  { label: "Video Switcher", value: "₱9,000", percent: "6%", width: "6%", color: "#a78bfa" },
  { label: "Packages", value: "₱0", percent: "0%", width: "0%", color: "#f472b6" },
];

/* -------------------------------------------------------------- dashboard */

function Sidebar() {
  return (
    <aside className="hidden w-[300px] shrink-0 flex-col border-r border-border bg-card/60 lg:flex">
      <div className="flex h-[72px] items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-3">
          <BrandMark className="size-8" />
          <div>
            <p className="font-display text-[15px] leading-none font-semibold tracking-[0.14em] uppercase">
              FoleyPix
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Admin workspace
            </p>
          </div>
        </div>
        <span className="text-muted-foreground">
          <Icon name="collapse" className="size-5" />
        </span>
      </div>

      <nav aria-label="Admin" className="flex-1 overflow-y-auto px-4 py-6">
        <p className="px-2 pb-3 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Operations
        </p>
        <ul className="space-y-1">
          {NAV.map((item) => (
            <li key={item.label}>
              <span
                aria-current={item.active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${
                  item.boxed
                    ? "border border-border bg-card font-medium text-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                } ${item.active ? "border-foreground/25" : ""}`}
              >
                <Icon name={item.icon} />
                <span className="flex-1">{item.label}</span>
                {item.active ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-3.5 text-muted-foreground"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex items-center gap-3 border-t border-border px-5 py-4">
        <span className="grid size-9 place-items-center rounded-full bg-muted text-xs font-bold text-foreground">
          FA
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">FoleyPix Admin</p>
          <p className="truncate text-xs text-muted-foreground">
            adminfoleypix@gmail.com
          </p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            aria-label="Sign out"
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <Icon name="logout" className="size-4" />
          </button>
        </form>
      </div>
    </aside>
  );
}

function StatCard({
  label,
  value,
  icon,
  children,
}: {
  label: string;
  value: string;
  icon: string;
  children?: ReactNode;
}) {
  return (
    <article className="flex min-h-[168px] flex-col rounded-xl border border-border bg-card p-6">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          {label}
        </h2>
        <span className="text-muted-foreground">
          <Icon name={icon} />
        </span>
      </div>
      <p className="mt-3 font-display text-3xl leading-none font-bold tracking-[-0.01em]">
        {value}
      </p>
      <div className="mt-auto pt-6">{children}</div>
    </article>
  );
}

function Donut() {
  return (
    <div
      aria-hidden="true"
      className="relative grid size-44 place-items-center rounded-full"
      style={{
        background:
          "conic-gradient(#c7d2fe 0% 60%, #4ade80 60% 72%, #fbbf24 72% 83%, #94a3b8 83% 93%, #a78bfa 93% 99%, #f472b6 99% 100%)",
      }}
    >
      <div className="grid size-28 place-items-center rounded-full bg-card text-center">
        <div>
          <p className="text-[9px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            Combined
          </p>
          <p className="font-display text-xl font-bold">₱144k</p>
        </div>
      </div>
    </div>
  );
}

function DashboardBody() {
  return (
    <div className="mx-auto w-full max-w-[1500px] px-6 py-8 xl:px-8">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
            Live operations &amp; rental intelligence
          </p>
          <h1 className="mt-2 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase">
            Dashboard
          </h1>
          <p className="mt-3 max-w-3xl text-sm text-muted-foreground">
            Reactive revenue analytics, equipment ROI payback, depreciation
            risk, and live rental operations.
          </p>
        </div>

        <div className="flex items-center rounded-lg border border-border bg-card p-1 text-xs font-medium">
          {["This Week", "This Month", "Quarter", "All Time 2026"].map(
            (period, index) => (
              <span
                key={period}
                className={`rounded-md px-4 py-1.5 ${
                  index === 1
                    ? "bg-muted font-semibold text-foreground"
                    : "text-muted-foreground"
                }`}
              >
                {period}
              </span>
            ),
          )}
        </div>
      </div>

      <div className="mt-8 flex items-center gap-8 border-b border-border text-sm">
        <span className="flex items-center gap-2 border-b-2 border-foreground pb-3 font-medium text-foreground">
          <Icon name="activity" />
          Analytics Overview
        </span>
        <span className="flex items-center gap-2 pb-3 text-muted-foreground">
          <Icon name="activity" />
          Live Operations
        </span>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total rental revenue"
          value="₱105,600"
          icon="revenue"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
              ↗ +207.0% <span className="font-normal">Vs Prev</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              6 rentals (last 30 days)
            </span>
          </div>
        </StatCard>

        <StatCard
          label="Collected vs. pending balance"
          value="₱85,900"
          icon="wallet"
        >
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-[81%] rounded-full bg-accent" />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-muted-foreground">
              Pending pickup:{" "}
              <span className="font-semibold text-foreground">₱19,700</span>
            </span>
            <span className="rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
              81% Paid
            </span>
          </div>
        </StatCard>

        <StatCard label="Fleet utilization rate" value="17%" icon="package">
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full w-[17%] rounded-full bg-foreground" />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-muted-foreground">
              9 of 54 physical units booked
            </span>
            <span className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium">
              Live Fleet
            </span>
          </div>
        </StatCard>

        <StatCard
          label="Fleet depreciated value (2026)"
          value="₱1,128,831"
          icon="layers"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-muted-foreground">
              vs. ₱2,515,458 Original SRP
            </span>
            <span className="rounded-full border border-border px-2.5 py-1 text-[11px] font-medium">
              −55%
            </span>
          </div>
        </StatCard>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <article className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Revenue trend (last 30 days)
              </p>
              <h2 className="mt-1.5 font-display text-xl leading-none font-bold uppercase">
                Rental revenue in PHP
              </h2>
            </div>
            <div className="text-right">
              <p className="font-display text-xl font-bold">₱105,600</p>
              <p className="text-[11px] text-muted-foreground">
                Hover a period bar for breakdown
              </p>
            </div>
          </div>

          <div className="mt-8 flex gap-4">
            <div className="flex h-[280px] flex-col justify-between pb-7 text-[10px] text-muted-foreground">
              <span>₱38.6k</span>
              <span>₱19.3k</span>
              <span>₱0</span>
            </div>

            <div className="relative grid h-[280px] flex-1 grid-cols-5 items-end gap-4 border-b border-border pb-0">
              {[0, 50, 100].map((top) => (
                <span
                  key={top}
                  aria-hidden="true"
                  className="absolute right-0 left-0 border-t border-dashed border-border"
                  style={{ top: `${top}%` }}
                />
              ))}
              {REVENUE.map((week, index) => (
                <div
                  key={week.label}
                  className="relative flex h-full flex-col justify-end"
                >
                  <div
                    className="w-full rounded-t-sm bg-gradient-to-b from-[#1c1c1c] to-[#d4d4d4]"
                    style={{ height: week.height }}
                  />
                  <span className="absolute -bottom-6 left-0 w-full text-center text-[10px] text-muted-foreground">
                    {week.label}
                  </span>
                  <span className="sr-only">
                    Week {index + 1} revenue
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="rounded-xl border border-border bg-card p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Mix by category
              </p>
              <h2 className="mt-1.5 font-display text-xl leading-none font-bold uppercase">
                Revenue breakdown
              </h2>
            </div>
            <span className="rounded-full border border-border px-3 py-1 text-[11px] font-medium">
              ₱144,100 Total
            </span>
          </div>

          <div className="mt-8 flex flex-col items-center gap-6 sm:flex-row">
            <Donut />

            <ul className="w-full flex-1 space-y-2.5">
              {BREAKDOWN.map((row) => (
                <li key={row.label}>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      aria-hidden="true"
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="flex-1 text-foreground">{row.label}</span>
                    <span className="font-semibold">{row.value}</span>
                    <span className="w-9 text-right text-muted-foreground">
                      ({row.percent})
                    </span>
                  </div>
                  <div className="mt-1 ml-4.5 h-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full"
                      style={{ width: row.width, backgroundColor: row.color }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </article>
      </div>
    </div>
  );
}

function AdminShell() {
  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-[72px] items-center gap-6 border-b border-border bg-background/85 px-6 backdrop-blur">
          <p className="hidden shrink-0 items-center gap-2 text-sm md:flex">
            <span className="text-muted-foreground">Operations</span>
            <span aria-hidden="true" className="text-muted-foreground">
              ›
            </span>
            <span className="font-semibold">Dashboard</span>
          </p>

          <div className="mx-auto flex h-11 w-full max-w-[600px] items-center gap-3 rounded-lg border border-border bg-card px-4 text-muted-foreground">
            <Icon name="search" />
            <span className="flex-1 text-sm">Search or press Ctrl + K</span>
            <span className="rounded border border-border px-1.5 py-0.5 text-[10px]">
              Ctrl K
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="relative text-muted-foreground">
              <Icon name="bell" className="size-5" />
              <span className="absolute -top-1.5 -right-2 grid size-4 place-items-center rounded-full bg-destructive text-[9px] font-bold text-white">
                3
              </span>
            </span>
            <ThemeToggle />
            <span className="flex items-center gap-2 rounded-xl border border-border bg-card px-2 py-1.5">
              <span className="grid size-7 place-items-center rounded-full bg-foreground text-[11px] font-bold text-background">
                F
              </span>
              <span className="hidden text-sm font-semibold sm:inline">
                FoleyPix Admin
              </span>
            </span>
          </div>
        </header>

        <main className="flex-1">
          <DashboardBody />
        </main>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- gate */

async function AdminGate() {
  // Session validation is time-dependent; defer it to request time.
  await connection();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims) {
    redirect("/auth/sign-in");
  }

  const appMetadata = (claims.app_metadata ?? {}) as { role?: unknown };
  if (appMetadata.role !== "admin") {
    redirect("/equipment");
  }

  return <AdminShell />;
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminShell />}>
      <AdminGate />
    </Suspense>
  );
}
