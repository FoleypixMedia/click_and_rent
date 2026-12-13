import type { Metadata } from "next";
import { SiteHeaderSession } from "@/components/site-header-session";
import { EquipmentCatalog } from "@/components/equipment/equipment-catalog";

export const metadata: Metadata = {
  title: "Equipment",
  description:
    "Browse professional photography, videography, and production equipment available for rent.",
};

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

        <EquipmentCatalog />
      </main>
    </div>
  );
}
