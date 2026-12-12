import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteHeaderSession } from "@/components/site-header-session";

export const metadata: Metadata = {
  title: "Equipment",
  description:
    "Browse professional photography, videography, and production equipment available for rent.",
};

const CATEGORIES = [
  { label: "All equipment", count: 18, active: true },
  { label: "Camera", count: 3 },
  { label: "Lens", count: 2 },
  { label: "Microphone", count: 3 },
  { label: "Audio Mixer & Recorder", count: 2 },
  { label: "Headphones", count: 1 },
  { label: "Monitor", count: 1 },
];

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

const MODELS = [
  {
    category: "Support · Tripod",
    name: "Manfrotto 502 Tripod Kit",
    price: "1,200",
    image: "/equipment/tripod.png",
  },
  {
    category: "Monitor · Field",
    name: "Feelworld LUT7 Monitor",
    price: "1,500",
    image: "/equipment/monitor.png",
  },
  {
    category: "Audio · Headphones",
    name: "Sony MDR-7506 Headphones",
    price: "600",
    image: "/equipment/headphones.png",
  },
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
      className="size-4"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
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

export default function EquipmentPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/equipment" />

      <main className="flex-1">
        <section className="border-b border-border bg-gradient-to-b from-background via-background to-muted/40 px-6 pt-20 pb-16">
          <div className="mx-auto w-full max-w-[1600px]">
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/50 bg-accent/10 px-3.5 py-1.5 text-xs font-medium text-accent">
              <span className="size-1.5 rounded-full bg-accent" />
              Live Rental Availability
            </span>

            <h1 className="mt-8 font-display text-[52px] leading-[0.95] font-bold tracking-[-0.01em] sm:text-6xl lg:text-[84px]">
              Explore Our Equipment
            </h1>

            <p className="mt-5 max-w-3xl text-[17px] leading-relaxed text-muted-foreground">
              Discover professional photography, videography, and production
              equipment available for rent.
            </p>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-[1600px] gap-8 px-6 py-12 lg:grid-cols-[280px_1fr]">
          <aside className="h-fit self-start overflow-hidden rounded-xl border border-border bg-card lg:sticky lg:top-24">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <SlidersIcon />
              <h2 className="font-display text-lg font-semibold">
                Search &amp; Filters
              </h2>
            </div>

            <div className="border-b border-border px-5 py-5">
              <label htmlFor="equipment-search" className="sr-only">
                Search equipment
              </label>
              <div className="flex h-10 items-center gap-2 rounded-lg bg-muted px-3 text-muted-foreground">
                <SearchIcon />
                <input
                  id="equipment-search"
                  type="search"
                  placeholder="Search equipment"
                  className="h-full w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                />
              </div>
            </div>

            <nav aria-label="Equipment category" className="px-3 py-5">
              <p className="px-2 text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Equipment category
              </p>
              <ul className="mt-3 space-y-0.5">
                {CATEGORIES.map((category) => (
                  <li key={category.label}>
                    <Link
                      href="/equipment"
                      aria-current={category.active ? "page" : undefined}
                      className={`flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors ${
                        category.active
                          ? "bg-muted font-medium text-foreground"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                      }`}
                    >
                      <span>{category.label}</span>
                      <span className="text-xs tabular-nums">
                        {category.count}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </aside>

          <div className="min-w-0">
            <details
              open
              className="group rounded-xl border border-border bg-card"
            >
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
                  18 equipment models
                </span>{" "}
                <span className="text-muted-foreground">All equipment</span>
              </p>

              <div className="flex items-center gap-3">
                <label
                  htmlFor="sort"
                  className="text-xs text-muted-foreground"
                >
                  Sort By
                </label>
                <select
                  id="sort"
                  defaultValue="name"
                  className="h-10 rounded-lg border border-border bg-card px-3 pr-9 text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
                >
                  <option value="name">Name</option>
                  <option value="price-asc">Price: low to high</option>
                  <option value="price-desc">Price: high to low</option>
                </select>
              </div>
            </div>

            <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {MODELS.map((model) => (
                <article
                  key={model.name}
                  className="overflow-hidden rounded-xl border border-border bg-card"
                >
                  <div className="relative h-[190px] bg-[#e9e9e9]">
                    <Image
                      src={model.image}
                      alt={model.name}
                      fill
                      sizes="(min-width: 1280px) 30vw, (min-width: 640px) 45vw, 100vw"
                      className="object-cover"
                    />
                    <span className="absolute top-3 left-3 inline-flex items-center rounded-full border border-accent/40 bg-accent/20 px-3 py-1 text-[11px] font-semibold text-accent">
                      3 Available
                    </span>
                  </div>

                  <div className="p-5">
                    <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                      {model.category}
                    </p>
                    <h2 className="mt-1.5 font-display text-lg leading-tight font-semibold">
                      {model.name}
                    </h2>
                    <p className="mt-3 font-display text-lg font-semibold">
                      ₱{model.price}{" "}
                      <span className="font-sans text-xs font-normal text-muted-foreground">
                        / day
                      </span>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
