import Image from "next/image";
import Link from "next/link";
import { BrandMark } from "@/components/brand";
import { SiteHeaderSession } from "@/components/site-header-session";

/* ------------------------------------------------------------------ icons */

function ArrowRight({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function CameraIcon() {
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
      <path d="M14.5 4h-5L8 6H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-4l-1.5-2Z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function VideoIcon() {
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
      <rect x="2" y="6" width="13" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </svg>
  );
}

function PackageIcon() {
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
      <path d="M21 8.5 12 3 3 8.5v7L12 21l9-5.5v-7Z" />
      <path d="m3 8.5 9 5.5 9-5.5" />
      <path d="M12 21v-7" />
      <path d="m7.5 5.75 9 5.5" />
    </svg>
  );
}

function CalendarIcon() {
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
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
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

function PlayIcon() {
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
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8 6 4-6 4V8Z" />
    </svg>
  );
}

/* ------------------------------------------------------------------- data */

const PATHS = [
  {
    icon: <CameraIcon />,
    eyebrow: "For creators & crews",
    title: "Rent pro equipment",
    body: "Cameras, lenses, audio, lighting, and support gear with live availability.",
    cta: "Browse the rental fleet",
    href: "/equipment",
  },
  {
    icon: <VideoIcon />,
    eyebrow: "For brands & events",
    title: "Book a production team",
    body: "Wedding, corporate, and birthday production tiers handled through one direct booking flow.",
    cta: "Explore media services",
    href: "/#services",
    featured: true,
  },
  {
    icon: <PackageIcon />,
    eyebrow: "For growing businesses",
    title: "Choose a content package",
    body: "Explore media service packages with clear service inclusions, equipment requirements, and one total price.",
    cta: "Compare packages",
    href: "/packages",
  },
];

const EQUIPMENT = [
  {
    brand: "Sony · Camera",
    name: "SONY ZV-E1",
    price: "4,500",
    image: "/equipment/sony-zv-e1.png",
  },
  {
    brand: "Sony · Camera",
    name: "Sony FX3",
    price: "6,000",
    image: "/equipment/sony-fx3.png",
  },
  {
    brand: "Nanlite · Lighting",
    name: "Nanlite FS-300C (RGB LED Light)",
    price: "2,800",
    image: "/equipment/nanlite-fs300c.png",
  },
];

const STEPS = [
  {
    number: "01",
    icon: <CalendarIcon />,
    title: "Choose your date",
    body: "See availability and build your booking around the real schedule.",
  },
  {
    number: "02",
    icon: <ShieldIcon />,
    title: "Confirm with confidence",
    body: "Transparent rates and a production-ready inventory—no surprise substitutions.",
  },
  {
    number: "03",
    icon: <PlayIcon />,
    title: "Create something great",
    body: "Pick up your gear or meet the crew, then focus on the work that matters.",
  },
];

/* ---------------------------------------------------------------- sections */

function Hero() {
  return (
    <section className="mx-auto w-full max-w-[1600px] px-6 pt-20 pb-16 sm:pt-24">
      <p className="text-center text-[11px] font-semibold tracking-[0.28em] text-muted-foreground uppercase">
        Choose your production path
      </p>

      <h1 className="mx-auto mt-5 max-w-4xl text-center font-display text-[42px] leading-[0.94] font-bold tracking-[-0.01em] uppercase sm:text-6xl lg:text-[64px]">
        Everything you need to
        <br className="hidden sm:block" /> create, in one place.
      </h1>

      <p className="mx-auto mt-6 max-w-2xl text-center text-[17px] leading-relaxed text-muted-foreground">
        Bring the idea. We&apos;ll help with the gear, the crew, or the entire
        production.
      </p>

      <div className="mt-14 grid gap-6 md:grid-cols-3">
        {PATHS.map((path) => (
          <article
            key={path.title}
            className={`flex min-h-[360px] flex-col rounded-2xl border p-9 sm:min-h-[390px] ${
              path.featured
                ? "border-foreground/35 bg-muted/40"
                : "border-border bg-card/30"
            }`}
          >
            <div className="grid size-12 place-items-center rounded-xl bg-muted/70 text-foreground">
              {path.icon}
            </div>

            <div className="mt-auto pt-16">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                {path.eyebrow}
              </p>
              <h2 className="mt-2 font-display text-[26px] leading-[1.05] font-bold tracking-[0.01em] uppercase">
                {path.title}
              </h2>
              <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
                {path.body}
              </p>
              <Link
                href={path.href}
                className="mt-6 inline-flex items-center gap-2 text-[15px] text-muted-foreground transition-colors hover:text-foreground"
              >
                {path.cta}
                <ArrowRight />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function MostRented() {
  return (
    <section
      id="equipment"
      className="mx-auto w-full max-w-[1600px] px-6 pt-10 pb-24"
    >
      <p className="text-[11px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
        Ready when you are
      </p>

      <div className="mt-4 flex items-end justify-between gap-6">
        <h2 className="font-display text-[40px] leading-[0.92] font-bold tracking-[-0.01em] uppercase sm:text-6xl">
          Most-rented equipment
        </h2>
        <Link
          href="/equipment"
          className="hidden items-center gap-2 pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground sm:inline-flex"
        >
          View all equipment
          <ArrowRight />
        </Link>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {EQUIPMENT.map((item) => (
          <article
            key={item.name}
            className="overflow-hidden rounded-xl border border-border bg-card"
          >
            <div className="relative aspect-[519/326] bg-[#e5e5e5]">
              <Image
                src={item.image}
                alt={item.name}
                fill
                sizes="(min-width: 768px) 33vw, 100vw"
                className="object-cover"
              />
            </div>
            <div className="p-6">
              <p className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
                {item.brand}
              </p>
              <h3 className="mt-2 font-display text-xl leading-tight font-semibold">
                {item.name}
              </h3>
              <p className="mt-3 font-display text-lg font-semibold">
                ₱{item.price}{" "}
                <span className="font-sans text-xs font-normal text-muted-foreground">
                  / day
                </span>
              </p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Process() {
  return (
    <section
      id="services"
      className="border-y border-border bg-card/30 px-6 py-24"
    >
      <div className="mx-auto grid w-full max-w-[1600px] items-start gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
            A smoother shoot starts here
          </p>
          <h2 className="mt-5 font-display text-5xl leading-[0.94] font-bold tracking-[-0.01em] uppercase sm:text-6xl">
            Less coordination.
            <br />
            More creating.
          </h2>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-muted-foreground">
            We built the booking experience around what production teams
            actually need: confidence, speed, and one accountable partner.
          </p>
        </div>

        <ol className="border-t border-border">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="flex items-start gap-5 border-b border-border py-7"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-muted text-foreground">
                {step.icon}
              </span>
              <span className="mt-1 text-xs font-medium text-muted-foreground tabular-nums">
                {step.number}
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-xl leading-none font-semibold uppercase">
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function PackageSection() {
  return (
    <section id="packages" className="mx-auto w-full max-w-[1600px] px-6 py-24">
      <div className="rounded-2xl border border-border bg-card p-9 sm:p-12">
        <span className="inline-flex items-center rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
          Media service packages
        </span>

        <div className="mt-9 grid items-end gap-12 lg:grid-cols-[1.55fr_1fr]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
              Clear scopes, one total price
            </p>
            <h2 className="mt-4 max-w-3xl font-display text-[44px] leading-[0.95] font-bold tracking-[-0.01em] uppercase sm:text-6xl">
              Production-ready packages with everything spelled out.
            </h2>
            <p className="mt-6 text-[15px] text-muted-foreground">
              Each package brings together the media services and equipment you
              need, with every inclusion and requirement laid out up front.
            </p>
          </div>

          <div className="lg:pb-1">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              Browse the catalogue
            </p>
            <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.01em]">
              Services and gear in one bundle
            </p>
            <Link
              href="/packages"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Browse packages
              <ArrowRight />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

function CallToAction() {
  return (
    <section id="about" className="px-6 py-28 text-center sm:py-32">
      <p className="text-[11px] font-semibold tracking-[0.24em] text-muted-foreground uppercase">
        Have a shoot in mind?
      </p>
      <h2 className="mx-auto mt-6 max-w-6xl font-display text-[44px] leading-[0.92] font-bold tracking-[-0.015em] uppercase sm:text-6xl lg:text-[72px]">
        Let&apos;s make it impossible to ignore.
      </h2>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-6">
        <Link
          href="/packages"
          className="inline-flex h-12 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Plan your production
          <ArrowRight />
        </Link>
        <Link
          href="/#equipment"
          className="text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          See our work
        </Link>
      </div>
    </section>
  );
}

const FOOTER_GROUPS = [
  {
    title: "Services",
    links: [
      { label: "Equipment Rental", href: "/equipment" },
      { label: "Media Services", href: "/#services" },
      { label: "Packages", href: "/packages" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/#about" },
      { label: "Selected Work", href: "/#about" },
      { label: "Book a Service", href: "/#services" },
      { label: "View Packages", href: "/packages" },
    ],
  },
];

function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto w-full max-w-[1600px] px-6 py-16">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="max-w-xs">
            <div className="flex items-center gap-3">
              <BrandMark />
              <span className="font-display text-lg font-semibold tracking-[0.16em] uppercase">
                FoleyPix
              </span>
            </div>
            <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
              Professional media services and equipment rental. Your vision,
              our craft.
            </p>
          </div>

          {FOOTER_GROUPS.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <h2 className="font-sans text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
                {group.title}
              </h2>
              <ul className="mt-6 space-y-3.5">
                {group.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          <div>
            <h2 className="font-sans text-[11px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
              Contact
            </h2>
            <ul className="mt-6 space-y-3.5 text-sm text-muted-foreground">
              <li>
                <a
                  href="mailto:hello@foleypix.com"
                  className="transition-colors hover:text-foreground"
                >
                  hello@foleypix.com
                </a>
              </li>
              <li>
                <a
                  href="tel:+639170000000"
                  className="transition-colors hover:text-foreground"
                >
                  +63 917 000 0000
                </a>
              </li>
              <li>San Mateo, Rizal Philippines</li>
            </ul>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2025 FoleyPix Media. All rights reserved.</p>
          <div className="flex gap-8">
            <Link href="/privacy" className="hover:text-foreground">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-foreground">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* -------------------------------------------------------------------- page */

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/" />

      <main className="flex-1">
        <Hero />
        <MostRented />
        <Process />
        <PackageSection />
        <CallToAction />
      </main>

      <SiteFooter />
    </div>
  );
}
