"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart/use-cart";
import { FieldError } from "@/components/feedback/field-error";
import { Skeleton } from "@/components/feedback/skeleton";
import {
  CART_LINE_ERRORS,
  MAX_CART_LINE_QUANTITY,
  cartLineKey,
  lineTotal,
  rentalDays,
  summarizeCart,
  type CartLine,
} from "@/lib/cart/cart";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency } from "@/lib/equipment/format";

function BagIcon({ className = "size-5" }: { className?: string }) {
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
      <path d="M6 2 4 6v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6l-2-4Z" />
      <path d="M4 6h16" />
      <path d="M16 10a4 4 0 0 1-8 0" />
    </svg>
  );
}

function TrashIcon() {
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
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5" />
    </svg>
  );
}

function CartLineCard({
  line,
  index,
}: {
  line: CartLine;
  index: number;
}) {
  const { updateQuantity, removeLine } = useCart();
  const key = cartLineKey(line);
  const errorId = `cart-quantity-error-${index}`;
  const [quantityError, setQuantityError] = useState<string | null>(null);

  const days = rentalDays(line);
  const datesLabel = formatSelectedDates(line.startDate, line.endDate);
  const total = lineTotal(line);

  function changeQuantity(next: number) {
    const result = updateQuantity(key, next);
    setQuantityError(result.ok ? null : result.error);
  }

  function handleDraftChange(value: string) {
    if (value.trim() === "") {
      setQuantityError(CART_LINE_ERRORS.quantityInvalid);
      return;
    }
    changeQuantity(Number(value));
  }

  return (
    <article className="rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex gap-4">
        <Link
          href={`/equipment/${line.equipmentId}`}
          aria-label={`View ${line.name}`}
          className="relative size-20 shrink-0 overflow-hidden rounded-lg border border-border bg-muted sm:size-24"
        >
          {line.image ? (
            <Image
              src={line.image}
              alt={line.name}
              fill
              sizes="96px"
              className="object-cover"
            />
          ) : (
            <span className="flex h-full items-center justify-center text-muted-foreground">
              <BagIcon />
            </span>
          )}
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-foreground">
                <Link
                  href={`/equipment/${line.equipmentId}`}
                  className="hover:underline"
                >
                  {line.name}
                </Link>
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {datesLabel ?? "Invalid rental dates"}
                {days !== null
                  ? ` · ${days} ${days === 1 ? "day" : "days"}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => removeLine(key)}
              aria-label={`Remove ${line.name} from cart`}
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
            >
              <TrashIcon />
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <label
                htmlFor={`cart-quantity-${index}`}
                className="block text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase"
              >
                Quantity
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => changeQuantity(line.quantity - 1)}
                  disabled={line.quantity <= 1}
                  aria-label={`Decrease quantity for ${line.name}`}
                  className="grid size-9 place-items-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  −
                </button>
                <input
                  id={`cart-quantity-${index}`}
                  type="number"
                  min={1}
                  max={MAX_CART_LINE_QUANTITY}
                  step={1}
                  value={line.quantity}
                  aria-invalid={quantityError ? true : undefined}
                  aria-describedby={quantityError ? errorId : undefined}
                  onChange={(event) => handleDraftChange(event.target.value)}
                  className="h-9 w-16 rounded-lg border border-border bg-input px-2 text-center text-sm font-semibold text-foreground focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
                />
                <button
                  type="button"
                  onClick={() => changeQuantity(line.quantity + 1)}
                  disabled={line.quantity >= MAX_CART_LINE_QUANTITY}
                  aria-label={`Increase quantity for ${line.name}`}
                  className="grid size-9 place-items-center rounded-lg border border-border text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
                >
                  +
                </button>
              </div>
              {quantityError ? (
                <FieldError id={errorId}>{quantityError}</FieldError>
              ) : null}
            </div>

            <div className="text-right">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Line total
              </p>
              <p className="mt-1 font-display text-xl font-bold">
                {formatCurrency(total)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {formatCurrency(line.pricePerDay)} / day
                {days !== null ? ` × ${days} × ${line.quantity}` : ""}
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function CartView() {
  const { lines, hydrated } = useCart();
  const summary = summarizeCart(lines);

  if (!hydrated) {
    return (
      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-36 w-full" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center rounded-xl border border-dashed border-border bg-card px-6 py-14 text-center">
        <span className="grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
          <BagIcon className="size-6" />
        </span>
        <h2 className="mt-5 font-display text-xl font-semibold uppercase">
          Your cart is empty
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Pick your equipment, choose rental dates, and add items to see your
          price summary here.
        </p>
        <Link
          href="/equipment"
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Browse equipment
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {lines.map((line, index) => (
          <CartLineCard key={cartLineKey(line)} line={line} index={index} />
        ))}
      </div>

      <aside className="h-fit rounded-xl border border-border bg-card p-6 lg:sticky lg:top-24">
        <h2 className="font-display text-xl font-bold tracking-tight uppercase">
          Price summary
        </h2>
        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted-foreground">
              Equipment ({summary.unitCount}{" "}
              {summary.unitCount === 1 ? "unit" : "units"})
            </dt>
            <dd className="font-medium">{formatCurrency(summary.subtotal)}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-border pt-3">
            <dt className="text-base font-semibold">Total</dt>
            <dd className="font-display text-2xl font-bold">
              {formatCurrency(summary.subtotal)}
            </dd>
          </div>
        </dl>
        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Totals use each item&apos;s selected dates (inclusive) and quantity.
          Availability is checked before your booking is submitted.
        </p>
        <Link
          href="/equipment"
          className="mt-5 inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
        >
          Continue shopping
        </Link>
      </aside>
    </div>
  );
}
