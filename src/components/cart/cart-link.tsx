"use client";

import Link from "next/link";
import { BagIcon } from "@/components/bag-icon";
import { useCart } from "@/components/cart/use-cart";

export function CartLink() {
  const { lines, hydrated } = useCart();
  const count = hydrated
    ? lines.reduce((total, line) => total + line.quantity, 0)
    : 0;
  const label =
    count > 0
      ? `Cart, ${count} ${count === 1 ? "item" : "items"}`
      : "Cart";

  return (
    <Link
      href="/cart"
      aria-label={label}
      className="relative hidden h-10 items-center gap-2 rounded-xl border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted sm:flex"
    >
      <BagIcon />
      Cart
      {count > 0 ? (
        <span
          aria-hidden="true"
          className="grid min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold text-primary-foreground"
        >
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </Link>
  );
}
