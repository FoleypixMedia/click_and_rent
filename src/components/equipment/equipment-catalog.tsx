"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Skeleton } from "@/components/feedback/skeleton";

export type CatalogItem = {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  pricePerDay: number;
  stock: number;
  image: string | null;
  imageHasBadge?: boolean;
};

type CatalogFilters = {
  search: string;
  category: string;
  maxPrice: number;
  availability: "all" | "available" | "unavailable";
  sort: "name" | "price-asc" | "price-desc";
};

export const DEFAULT_FILTERS: CatalogFilters = {
  search: "",
  category: "all",
  maxPrice: 6000,
  availability: "all",
  sort: "name",
};

const POLICY = [
  {
    title: "Inspection",
    body: "Must inspect gear upon release; unreported issues are assumed to occur during rental.",
  },
  {
    title: "Minor / repairable damage",
    body: "Renter covers 100% of authorized service center repair costs + downtime fee.",
  },
  {
    title: "Total damage / lost item",
    body: "Renter is liable for the item's Current Depreciated Value listed in the Full Agreement.",
  },
  {
    title: "Late return",
    body: "Daily rental rate penalty applies per day overdue.",
  },
];

const priceFormatter = new Intl.NumberFormat("en-PH");

const AVAILABILITY_OPTIONS: { value: "all" | "available" | "unavailable"; label: string }[] = [
  { value: "all", label: "All" },
  { value: "available", label: "Available" },
  { value: "unavailable", label: "Unavailable" },
];

function SlidersIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
      <circle cx="16" cy="6" r="2" />
      <circle cx="10" cy="12" r="2" />
      <circle cx="18" cy="18" r="2" />
    </svg>
  );
}

function SearchIcon() {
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
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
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

function ShieldIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function ChevronIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

function priceDisplay(value: number): string {
  return `₱${priceFormatter.format(value)}`;
}

export function EquipmentCatalog({
  items = [],
  categories = null,
}: {
  items?: CatalogItem[];
  categories: Array<{ id: string; name: string }> | null;
}) {
  const [filters, setFilters] = useState<CatalogFilters>(DEFAULT_FILTERS);

  const results = useMemo(() => {
    const query = filters.search.trim().toLowerCase();

    return items
      .filter((item) => {
        if (filters.category !== "all" && item.category !== filters.category) {
          return false;
        }

        if (
          query &&
          !`${item.name} ${item.categoryLabel}`.toLowerCase().includes(query)
        ) {
          return false;
        }

        if (item.pricePerDay > filters.maxPrice) {
          return false;
        }

        if (filters.availability === "available" && item.stock <= 0) {
          return false;
        }

        if (filters.availability === "unavailable" && item.stock > 0) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (filters.sort === "price-asc") return a.pricePerDay - b.pricePerDay;
        if (filters.sort === "price-desc") return b.pricePerDay - a.pricePerDay;
        return a.name.localeCompare(b.name);
      });
  }, [items, filters]);

  const active = Object.values(filters).some(
    (value, index) =>
      index > 0
        ? value !== Object.values(DEFAULT_FILTERS)[index]
        : value !== DEFAULT_FILTERS.search,
  );
  const activeCategory = filters.category === "all" ? "" : filters.category;
  const rangePercent =
    filters.maxPrice === 6000
      ? 0
      : ((filters.maxPrice - 200) / (6000 - 200)) * 100;

  function update(patch: Partial<CatalogFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function reset() {
    setFilters(DEFAULT_FILTERS);
  }

  return (
    <section className="mx-auto grid w-full max-w-[1600px] gap-8 px-6 py-12 lg:grid-cols-[280px_1fr]">
      <aside className="h-fit self-start overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-24">
        <div className="flex items-center gap-2 border-b border-border px-5 py-4">
          <SlidersIcon />
          <h2 className="font-display text-lg font-semibold">Search &amp; Filters</h2>
        </div>

        <div className="space-y-6 border-b border-border px-5 py-5">
          <div>
            <label htmlFor="equipment-search" className="sr-only">
              Search equipment
            </label>
            <div className="flex h-10 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground">
              <SearchIcon />
              <input
                id="equipment-search"
                type="search"
                value={filters.search}
                onChange={(event) => update({ search: event.target.value })}
                placeholder="Search equipment"
                className="h-full w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Equipment category
            </legend>
            <div className="mt-3 space-y-0.5">
              <button
                key="all"
                type="button"
                onClick={() => update({ category: "all" })}
                aria-pressed={filters.category === "all"}
                className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors ${
                  filters.category === "all"
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <span>All equipment</span>
                <span className="text-xs tabular-nums">{items.length}</span>
              </button>
              {(categories ?? []).map((cat) => {
                const selected = filters.category === cat.id;
                const count = items.filter(
                  (i) => i.category === cat.id,
                ).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => update({ category: cat.id })}
                    aria-pressed={selected}
                    className={`flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors ${
                      selected
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className="text-xs tabular-nums">{count}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Price range
            </legend>
            <p className="mt-3 text-sm font-semibold text-foreground">
              Up to {priceDisplay(filters.maxPrice)}{" "}
              <span className="font-normal text-muted-foreground">/ day</span>
            </p>
            <input
              type="range"
              min={200}
              max={6000}
              step={100}
              value={filters.maxPrice}
              onChange={(event) =>
                update({ maxPrice: Number(event.target.value) })
              }
              aria-label="Maximum price per day"
              style={{
                background: `linear-gradient(to right, var(--foreground) 0%, var(--foreground) ${rangePercent}%, var(--muted) ${rangePercent}%, var(--muted) 100%)`,
              }}
              className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/40 [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-foreground [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-foreground [&::-webkit-slider-thumb]:shadow-sm"
            />
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>₱200</span>
              <span>₱6,000</span>
            </div>
          </fieldset>

          <div className="-mx-5 border-t border-border px-5 pt-5">
            <p className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Availability
            </p>
            <div className="mt-3 space-y-0.5">
              {AVAILABILITY_OPTIONS.map((option) => {
                const selected = filters.availability === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => update({ availability: option.value })}
                    aria-pressed={selected}
                    className={`flex w-full items-center rounded-md px-2.5 py-2 text-sm transition-colors ${
                      selected
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          {active ? (
            <button
              type="button"
              onClick={reset}
              className="text-xs font-medium text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
            >
              Clear all filters
            </button>
          ) : null}
        </div>
      </aside>

      <div className="min-w-0">
        <details open className="group rounded-xl border border-border bg-card">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-6 py-5 [&::-webkit-details-marker]:hidden">
            <span className="grid size-9 place-items-center rounded-lg border border-border text-foreground">
              <ShieldIcon />
            </span>
            <span className="min-w-0">
              <span className="block text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                Rental policy
              </span>
              <span className="mt-0.5 block font-display text-lg leading-none font-semibold uppercase">
                Damage, loss &amp; contract summary
              </span>
            </span>
            <ChevronIcon className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>

          <div className="grid gap-3 border-t border-border p-5 sm:grid-cols-2 xl:grid-cols-4">
            {POLICY.map((rule) => (
              <div
                key={rule.title}
                className="rounded-lg border border-border bg-background/60 p-4"
              >
                <h3 className="font-display text-[13px] leading-tight font-semibold uppercase">
                  {rule.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {rule.body}
                </p>
              </div>
            ))}
          </div>
        </details>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm">
            <span className="font-semibold text-foreground">
              {results.length} equipment{" "}
              {results.length === 1 ? "model" : "models"}
            </span>{" "}
            <span className="text-muted-foreground">
              {activeCategory || "All categories"}
            </span>
          </p>

          <div className="flex items-center gap-3">
            <label htmlFor="equipment-sort" className="text-xs text-muted-foreground">
              Sort By
            </label>
            <select
              id="equipment-sort"
              value={filters.sort}
              onChange={(event) =>
                update({ sort: event.target.value as CatalogFilters["sort"] })
              }
              className="h-10 rounded-lg border border-border bg-card px-3 pr-9 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            >
              <option value="name">Name</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
            </select>
          </div>
        </div>

        {results.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center">
            <h2 className="font-display text-xl font-semibold uppercase">
              No equipment matches
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
              Try a different category, widen the price range, or search for
              another item.
            </p>
            <button
              type="button"
              onClick={reset}
              className="mt-6 inline-flex h-10 items-center rounded-lg border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {results.map((model) => (
              <article
                key={model.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-foreground/25"
              >
                <Link
                  href={`/equipment/${model.id}`}
                  aria-label={`View ${model.name}`}
                  className="group relative block aspect-[16/10] bg-[#e9e9e9]"
                >
                  {model.image ? (
                    <Image
                      src={model.image}
                      alt={model.name}
                      fill
                      sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 100vw"
                      className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <Skeleton className="absolute inset-0 h-full w-full" />
                  )}
                  {model.stock > 0 ? (
                    <span
                      className="absolute top-3 left-3 inline-flex items-center rounded-full border border-accent/40 px-3 py-1 text-[11px] font-semibold text-accent"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--accent) 14%, var(--card))",
                      }}
                    >
                      {model.stock} Available
                    </span>
                  ) : null}
                </Link>

                <div className="flex flex-1 flex-col p-5">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    {model.categoryLabel.split(" · ")[0] ?? ""}
                  </p>
                  <h2 className="mt-2 text-base font-bold text-foreground">
                    <Link
                      href={`/equipment/${model.id}`}
                      className="hover:underline"
                    >
                      {model.name}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {model.stock > 0 ? `${model.stock} available` : "Out of stock"}
                  </p>

                  <div className="mt-auto flex items-center justify-between gap-3 pt-8">
                    <p className="font-display text-xl font-semibold">
                      {priceDisplay(model.pricePerDay)}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        / day
                      </span>
                    </p>
                    {model.stock > 0 ? (
                      <Link
                        href={`/equipment/${model.id}`}
                        className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        <BagIcon />
                        Choose Dates
                      </Link>
                    ) : (
                      <span className="inline-flex h-10 items-center rounded-lg border border-border bg-muted px-4 text-sm font-medium text-muted-foreground">
                        Out of stock
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
