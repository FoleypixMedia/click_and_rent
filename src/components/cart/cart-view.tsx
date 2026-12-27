"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { checkCartAvailability } from "@/app/cart/availability-action";
import { submitCartBooking } from "@/app/cart/submit-action";
import { BagIcon } from "@/components/bag-icon";
import { useCart } from "@/components/cart/use-cart";
import { FieldError } from "@/components/feedback/field-error";
import { Skeleton } from "@/components/feedback/skeleton";
import { signInHref } from "@/lib/auth/next";
import {
  CART_AVAILABILITY_ERRORS,
  buildCartAvailabilityRequest,
  cartLineAvailabilityError,
  describeCartAvailability,
  type CartAvailabilityUiState,
} from "@/lib/cart/availability";
import {
  CART_LINE_ERRORS,
  cartLineKey,
  lineTotal,
  rentalDays,
  summarizeCart,
  type CartLine,
} from "@/lib/cart/cart";
import { getCartSubmissionKey } from "@/lib/cart/cart-store";
import {
  CART_SUBMISSION_ERRORS,
  buildCartSubmissionRequest,
} from "@/lib/cart/submission";
import { formatSelectedDates } from "@/lib/equipment/availability";
import { formatCurrency } from "@/lib/equipment/format";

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
  availabilityError,
}: {
  line: CartLine;
  index: number;
  availabilityError: string | null;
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
              <BagIcon className="size-5" />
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
              {availabilityError ? (
                <p className="mt-2 text-xs font-medium text-destructive">
                  {availabilityError}
                </p>
              ) : null}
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
                  max={line.maxQuantity}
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
                  disabled={line.quantity >= line.maxQuantity}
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

const AVAILABILITY_TONE_CLASSES: Record<
  ReturnType<typeof describeCartAvailability>["tone"],
  string
> = {
  neutral: "border-border bg-background text-foreground",
  checking: "border-border bg-muted/60 text-foreground",
  positive: "border-accent/40 bg-accent/10 text-accent",
  negative: "border-destructive/30 bg-destructive/5 text-destructive",
};

function CartAvailabilityPanel({
  state,
  onRetry,
}: {
  state: CartAvailabilityUiState;
  onRetry: () => void;
}) {
  const description = describeCartAvailability(state);

  return (
    <div
      role={description.tone === "negative" ? "alert" : "status"}
      aria-live="polite"
      aria-busy={state.status === "checking"}
      className={`mt-5 rounded-lg border px-4 py-3 ${AVAILABILITY_TONE_CLASSES[description.tone]}`}
    >
      <p className="text-xs font-semibold">{description.title}</p>
      <p className="mt-1 text-[11px] leading-relaxed opacity-90">
        {description.message}
      </p>
      {description.showSignInLink ? (
        <Link
          href={signInHref("/cart")}
          className="mt-3 inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          Sign in
        </Link>
      ) : null}
      {description.showRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}

type SubmitUiState =
  | { status: "idle" }
  | { status: "submitting"; lines: ReadonlyArray<CartLine> }
  | { status: "error"; error: string; lines: ReadonlyArray<CartLine> };

export function CartView() {
  const { lines, hydrated, clear } = useCart();
  const router = useRouter();
  const summary = summarizeCart(lines);
  const [requestToken, setRequestToken] = useState(0);
  const [submitState, setSubmitState] = useState<SubmitUiState>({
    status: "idle",
  });
  const [availability, setAvailability] = useState<{
    lines: ReadonlyArray<CartLine> | null;
    token: number;
    state: CartAvailabilityUiState;
  }>({
    lines: null,
    token: -1,
    state: { status: "idle" },
  });

  useEffect(() => {
    if (!hydrated || lines.length === 0) return;

    let cancelled = false;
    const requestLines = lines;
    const token = requestToken;

    void checkCartAvailability(buildCartAvailabilityRequest(lines))
      .then((result) => {
        if (cancelled) return;
        const nextState: CartAvailabilityUiState =
          result.status === "valid" || result.status === "invalid"
            ? { status: result.status, lines: result.lines }
            : result.status === "signIn"
              ? { status: "signIn", error: result.error }
              : { status: "unavailable", error: result.error };
        setAvailability({ lines: requestLines, token, state: nextState });
      })
      .catch(() => {
        if (cancelled) return;
        setAvailability({
          lines: requestLines,
          token,
          state: {
            status: "unavailable",
            error: CART_AVAILABILITY_ERRORS.unavailable,
          },
        });
      });

    return () => {
      cancelled = true;
    };
  }, [hydrated, lines, requestToken]);

  const currentAvailability: CartAvailabilityUiState =
    !hydrated || lines.length === 0
      ? { status: "idle" }
      : availability.lines === lines && availability.token === requestToken
        ? availability.state
        : { status: "checking" };

  // A changed cart starts a new attempt; stale submit errors or pending state
  // from the previous contents are ignored without an extra effect render.
  const currentSubmitState: SubmitUiState =
    submitState.status === "idle" || submitState.lines === lines
      ? submitState
      : { status: "idle" };

  async function handleSubmitBooking() {
    if (
      currentSubmitState.status === "submitting" ||
      currentAvailability.status !== "valid"
    ) {
      return;
    }

    const attemptLines = lines;
    const idempotencyKey = getCartSubmissionKey(attemptLines);
    setSubmitState({ status: "submitting", lines: attemptLines });

    try {
      const result = await submitCartBooking(
        buildCartSubmissionRequest(attemptLines, idempotencyKey),
      );

      if (result.status === "success") {
        clear();
        router.push(`/bookings/${result.reference}?submitted=1`);
        return;
      }

      if (result.status === "signIn") {
        router.push(signInHref("/cart"));
        return;
      }

      setSubmitState({
        status: "error",
        error: result.error,
        lines: attemptLines,
      });
      if (result.status === "invalid") {
        setRequestToken((count) => count + 1);
      }
    } catch {
      setSubmitState({
        status: "error",
        error: CART_SUBMISSION_ERRORS.unavailable,
        lines: attemptLines,
      });
    }
  }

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
          <CartLineCard
            key={cartLineKey(line)}
            line={line}
            index={index}
            availabilityError={cartLineAvailabilityError(
              currentAvailability,
              index,
            )}
          />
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
          Totals use each line&apos;s selected dates (inclusive) and quantity.
          Availability is validated against current availability for your
          whole selection.
        </p>
        <CartAvailabilityPanel
          state={currentAvailability}
          onRetry={() => setRequestToken((count) => count + 1)}
        />
        <div className="mt-4 space-y-2">
          {currentAvailability.status === "signIn" ? (
            <Link
              href={signInHref("/cart")}
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              Sign in to submit booking
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleSubmitBooking}
              disabled={
                currentAvailability.status !== "valid" ||
                currentSubmitState.status === "submitting"
              }
              className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {currentSubmitState.status === "submitting"
                ? "Submitting booking…"
                : "Submit booking"}
            </button>
          )}
          {currentSubmitState.status === "error" ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive"
            >
              {currentSubmitState.error}
            </p>
          ) : null}
          {currentAvailability.status === "valid" &&
          currentSubmitState.status !== "error" ? (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Submitting creates a pending booking and holds the selected units
              for 24 hours. Payment stays unpaid until handled separately.
            </p>
          ) : null}
        </div>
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
