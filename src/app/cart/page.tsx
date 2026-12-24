import type { Metadata } from "next";
import { SiteHeaderSession } from "@/components/site-header-session";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Cart",
  description: "Review your rental equipment cart and price summary.",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <div className="flex flex-1 flex-col">
      <SiteHeaderSession current="/cart" />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-6 py-12">
        <p className="text-[11px] font-semibold tracking-[0.22em] text-muted-foreground uppercase">
          Rental
        </p>
        <h1 className="mt-3 font-display text-4xl leading-none font-bold tracking-[-0.01em] uppercase sm:text-5xl">
          Your Cart
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Review your equipment, rental dates, quantities, and estimated
          total. Availability is checked on the server for your whole
          selection before you continue.
        </p>

        <CartView />
      </main>
    </div>
  );
}
