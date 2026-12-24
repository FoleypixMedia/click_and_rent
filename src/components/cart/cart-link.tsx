"use client";

import Link from "next/link";
import { useCart } from "@/components/cart/use-cart";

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
