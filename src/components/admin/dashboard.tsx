import type { ReactNode } from "react";
import { Icon } from "@/components/admin/icon";
import { Skeleton } from "@/components/feedback/skeleton";

/* ------------------------------------------------------------------- data */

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

/* -------------------------------------------------------------- dashboard */

export function DashboardBody({
  isLoading = false,
}: {
  isLoading?: boolean;
}) {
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

      {isLoading ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((index) => (
            <article
              key={index}
              className="flex min-h-[168px] flex-col rounded-xl border border-border bg-card p-6"
            >
              <Skeleton className="mt-3 h-4 w-1/3" />
              <Skeleton className="mt-auto pt-6 h-10 w-1/2" />
              <div className="mt-auto pt-6">
                <Skeleton className="h-1.5 overflow-hidden rounded-full bg-muted" />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total rental revenue" value="₱105,600" icon="revenue">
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
      )}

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
                  <span className="sr-only">Week {index + 1} revenue</span>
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
