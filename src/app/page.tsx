import { SiteHeader } from "@/components/site-header";

const CATEGORIES = [
  { name: "Cameras", available: 3, blurb: "Cinema bodies and production kits." },
  { name: "Lighting", available: 5, blurb: "Strobes, panels, and modifiers." },
  { name: "Audio", available: 3, blurb: "Recorders, mics, and wireless kits." },
];

export default function Home() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />

      <main className="flex-1">
        <section className="mx-auto w-full max-w-6xl px-6 pt-20 pb-16 sm:pt-28">
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
            <span className="size-1.5 rounded-full bg-accent" />
            Live Rental Availability
          </span>

          <h1 className="mt-8 max-w-4xl text-5xl leading-[0.95] font-bold sm:text-7xl">
            Explore Our Equipment
          </h1>

          <p className="mt-6 max-w-2xl text-lg text-muted-foreground">
            Discover professional photography, videography, and production
            equipment available for rent.
          </p>
        </section>

        <section
          aria-label="Equipment categories"
          className="mx-auto w-full max-w-6xl px-6 pb-24"
        >
          <div className="grid gap-4 sm:grid-cols-3">
            {CATEGORIES.map((category) => (
              <article
                key={category.name}
                className="rounded-xl border border-border bg-card p-6 text-card-foreground"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="text-xl font-semibold">{category.name}</h2>
                  <span className="shrink-0 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
                    {category.available} Available
                  </span>
                </div>
                <p className="mt-3 text-sm text-muted-foreground">
                  {category.blurb}
                </p>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-6 text-xs text-muted-foreground">
          <span className="font-display uppercase tracking-wide">
            FoleyPix Media
          </span>
          <span>Professional rental and production services.</span>
        </div>
      </footer>
    </div>
  );
}
