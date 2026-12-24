"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { fetchEquipmentAvailability } from "@/app/equipment/[id]/availability-action";
import { useCart } from "@/components/cart/use-cart";
import { FieldError } from "@/components/feedback/field-error";
import { Skeleton } from "@/components/feedback/skeleton";
import {
  AVAILABILITY_CHECK_ERRORS,
  describeAvailability,
  parseAvailabilityDates,
  type AvailabilityUiState,
} from "@/lib/equipment/availability";
import { formatCurrency } from "@/lib/equipment/format";
import type { EquipmentSpecification } from "@/lib/equipment/specifications";

export type EquipmentDetailItem = {
  id: string;
  name: string;
  category: string;
  brand: string | null;
  description: string | null;
  pricePerDay: number;
  available: number;
  total: number;
  image: string | null;
  specifications: EquipmentSpecification[];
};

type DetailTab = "overview" | "specifications";

function ChevronLeftIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-4"
    >
      <path d="m15 18-6-6 6-6" />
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

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/60 px-4 py-3">
      <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

export function EquipmentDetail({
  equipment,
  minDate,
}: {
  equipment: EquipmentDetailItem;
  minDate: string;
}) {
  const { addLine } = useCart();
  const [tab, setTab] = useState<DetailTab>("overview");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [cartFeedback, setCartFeedback] = useState<
    { kind: "added" | "error"; message: string } | null
  >(null);
  const [availabilityState, setAvailabilityState] =
    useState<AvailabilityUiState>({ status: "idle" });
  const latestRequestId = useRef(0);

  function updateDates(nextStart: string, nextEnd: string) {
    setStartDate(nextStart);
    setEndDate(nextEnd);
    setCartFeedback(null);
    const requestId = ++latestRequestId.current;
    const range = parseAvailabilityDates(nextStart, nextEnd, minDate);

    if (!range.ok) {
      setAvailabilityState(
        nextStart && nextEnd
          ? {
              status: "failed",
              failure: { reason: "validation", error: range.error },
            }
          : {
              status: nextStart || nextEnd ? "incomplete" : "idle",
            },
      );
      return;
    }

    setAvailabilityState({ status: "checking" });

    void fetchEquipmentAvailability({
      equipmentId: equipment.id,
      startDate: nextStart,
      endDate: nextEnd,
    })
      .then((result) => {
        if (requestId !== latestRequestId.current) return;
        setAvailabilityState(
          result.ok
            ? {
                status: "ready",
                counts: { available: result.available, total: result.total },
              }
            : {
                status: "failed",
                failure: { reason: result.reason, error: result.error },
              },
        );
        if (result.ok) {
          setQuantity((current) =>
            Math.max(1, Math.min(current, Math.max(result.available, 1))),
          );
        }
      })
      .catch(() => {
        if (requestId !== latestRequestId.current) return;
        setAvailabilityState({
          status: "failed",
          failure: {
            reason: "unavailable",
            error: AVAILABILITY_CHECK_ERRORS.unavailable,
          },
        });
      });
  }

  const view = describeAvailability({
    unitCounts: { available: equipment.available, total: equipment.total },
    startDate,
    endDate,
    state: availabilityState,
  });

  const category = equipment.category || "Uncategorized";
  const maxQuantity =
    availabilityState.status === "ready"
      ? Math.max(availabilityState.counts.available, 1)
      : Math.max(equipment.available, 1);
  const canAddToCart =
    availabilityState.status === "ready" &&
    availabilityState.counts.available > 0 &&
    quantity <= availabilityState.counts.available;

  function updateQuantity(nextQuantity: number) {
    if (!Number.isInteger(nextQuantity) || nextQuantity < 1) return;
    if (nextQuantity > maxQuantity) return;
    setQuantity(nextQuantity);
    setCartFeedback(null);
  }

  function handleAddToCart() {
    if (!canAddToCart || availabilityState.status !== "ready") return;

    const result = addLine(
      {
        equipmentId: equipment.id,
        name: equipment.name,
        pricePerDay: equipment.pricePerDay,
        image: equipment.image,
        startDate,
        endDate,
        quantity,
      },
      { maxQuantity: availabilityState.counts.available, minDate },
    );

    if (result.ok) {
      setCartFeedback({
        kind: "added",
        message: `${quantity} × ${equipment.name} added to your cart.`,
      });
    } else {
      setCartFeedback({ kind: "error", message: result.error });
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-8">
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
      >
        <Link href="/equipment" className="transition-colors hover:text-foreground">
          Equipment
        </Link>
        <span aria-hidden="true">/</span>
        <span>{category}</span>
        <span aria-hidden="true">/</span>
        <span className="text-foreground">{equipment.name}</span>
      </nav>

      <Link
        href="/equipment"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeftIcon />
        Back to equipment
      </Link>

      <section className="grid gap-8 lg:grid-cols-[1.05fr_1fr]">
        <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-card">
          {equipment.image ? (
            <Image
              src={equipment.image}
              alt={equipment.name}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <Skeleton className="h-full w-full" />
            </div>
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded-full border border-border bg-muted px-3 py-1 text-[11px] font-medium text-muted-foreground">
              {category}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold ${
                view.badgeTone === "positive"
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-border bg-muted text-muted-foreground"
              }`}
            >
              {view.badgeLabel}
            </span>
          </div>

          <h1 className="mt-4 font-display text-3xl leading-tight font-bold tracking-tight uppercase">
            {equipment.name}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {equipment.description?.trim()
              ? equipment.description
              : `${equipment.name} available for rent.`}
          </p>

          <div className="mt-6 border-t border-border pt-5">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              Rental price per day
            </p>
            <p className="mt-1 font-display text-3xl font-bold">
              {formatCurrency(equipment.pricePerDay)}
              <span className="ml-1 font-sans text-sm font-normal text-muted-foreground">
                / day
              </span>
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Quantity
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateQuantity(quantity - 1)}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                  className="grid size-8 place-items-center rounded-md border border-border text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  −
                </button>
                <span className="w-6 text-center text-sm font-semibold">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateQuantity(quantity + 1)}
                  disabled={quantity >= maxQuantity}
                  aria-label="Increase quantity"
                  className="grid size-8 place-items-center rounded-md border border-border text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  +
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Rental duration
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="detail-start-date"
                    className="mb-1 block text-[11px] text-muted-foreground"
                  >
                    Start date
                  </label>
                  <input
                    id="detail-start-date"
                    type="date"
                    value={startDate}
                    min={minDate}
                    aria-describedby="availability-date-status"
                    aria-invalid={view.markDatesInvalid ? true : undefined}
                    onChange={(event) =>
                      updateDates(event.target.value, endDate)
                    }
                    className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground transition-colors focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="detail-end-date"
                    className="mb-1 block text-[11px] text-muted-foreground"
                  >
                    End date
                  </label>
                  <input
                    id="detail-end-date"
                    type="date"
                    value={endDate}
                    min={startDate || minDate}
                    aria-describedby="availability-date-status"
                    aria-invalid={view.markDatesInvalid ? true : undefined}
                    onChange={(event) =>
                      updateDates(startDate, event.target.value)
                    }
                    className="h-10 w-full rounded-lg border border-border bg-input px-3 text-sm text-foreground transition-colors focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
                  />
                </div>
              </div>
              <p
                id="availability-date-status"
                role="status"
                aria-live="polite"
                className={`mt-2 text-[11px] leading-relaxed ${
                  view.messageIsError
                    ? "text-destructive"
                    : "text-muted-foreground"
                }`}
              >
                {view.message}
                {view.showSignInLink ? (
                  <>
                    {" "}
                    <Link
                      href="/auth/sign-in"
                      className="font-semibold text-foreground underline underline-offset-2"
                    >
                      Sign in
                    </Link>
                  </>
                ) : null}
              </p>
            </div>

            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                Pickup options
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled
                  className="h-10 rounded-lg border border-border bg-muted text-sm font-semibold text-foreground disabled:cursor-not-allowed disabled:opacity-70"
                >
                  Pickup
                </button>
                <button
                  type="button"
                  disabled
                  className="h-10 rounded-lg border border-border bg-card text-sm font-medium text-muted-foreground disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Delivery
                </button>
              </div>
            </div>
          </div>

          <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
            Choose rental dates with available stock to add this item to your
            cart. Pickup and delivery options are coming soon.
          </p>

          <button
            type="button"
            onClick={handleAddToCart}
            disabled={!canAddToCart}
            title={view.buttonTitle}
            className="mt-5 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-70"
          >
            <BagIcon />
            Add to Cart
          </button>
          {cartFeedback?.kind === "added" ? (
            <p
              role="status"
              aria-live="polite"
              className="mt-3 text-sm text-muted-foreground"
            >
              {cartFeedback.message}{" "}
              <Link
                href="/cart"
                className="font-semibold text-foreground underline underline-offset-2"
              >
                View cart
              </Link>
            </p>
          ) : null}
          {cartFeedback?.kind === "error" ? (
            <FieldError>{cartFeedback.message}</FieldError>
          ) : null}
        </div>
      </section>

      <section className="mt-8 overflow-hidden rounded-xl border border-border bg-card">
        <div
          role="tablist"
          aria-label="Equipment details"
          className="flex items-center gap-1 border-b border-border px-4 py-2"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "specifications", label: "Specifications" },
            ] as const
          ).map((option) => {
            const selected = tab === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`equipment-panel-${option.id}`}
                onClick={() => setTab(option.id)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {tab === "overview" ? (
          <div
            id="equipment-panel-overview"
            role="tabpanel"
            className="p-6"
          >
            <p className="text-[10px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              Professional rental equipment
            </p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight uppercase">
              {equipment.name}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {equipment.description?.trim()
                ? equipment.description
                : "No overview provided."}
            </p>

            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Equipment category" value={category} />
              <StatCard label="Brand" value={equipment.brand?.trim() || "—"} />
              <StatCard
                label="Rental price"
                value={`${formatCurrency(equipment.pricePerDay)} per day`}
              />
              <StatCard label={view.statusLabel} value={view.statusValue} />
            </div>
          </div>
        ) : (
          <div
            id="equipment-panel-specifications"
            role="tabpanel"
            className="p-6"
          >
            {equipment.specifications.length > 0 ? (
              <dl className="grid gap-3 sm:grid-cols-2">
                {equipment.specifications.map((spec, index) => (
                  <div
                    key={`${spec.label}-${index}`}
                    className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background/60 px-4 py-3"
                  >
                    <dt className="text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase">
                      {spec.label}
                    </dt>
                    <dd className="text-sm font-medium text-foreground">
                      {spec.value || "—"}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                No specifications listed for this equipment yet.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
