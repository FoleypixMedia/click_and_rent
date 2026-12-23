"use client";

import Image from "next/image";
import { useState } from "react";
import { archiveEquipment, restoreEquipment } from "@/app/admin/equipment/action";
import { Skeleton } from "@/components/feedback/skeleton";
import { formatCurrency } from "@/lib/equipment/format";
import {
  UNIT_STATUS_LABELS,
  summarizeUnits,
  unavailableUnitCounts,
  unitStatusBadgeClass,
  type UnitSummary,
} from "@/lib/equipment/units";
import { ConfirmArchiveModal } from "../modals/confirm-archive-modal";
import type { AdminEquipment, AdminEquipmentUnit } from "../../types";

type PendingArchive = {
  id: string;
  name: string;
  archived: boolean;
};

type ArchiveError = {
  name: string;
  message: string;
};

function UnavailableUnitsCell({ summary }: { summary: UnitSummary }) {
  if (summary.total === 0) {
    return <span className="text-xs text-muted-foreground">No units</span>;
  }

  const unavailable = unavailableUnitCounts(summary);
  if (unavailable.length === 0) {
    return (
      <span className="text-xs text-muted-foreground">All available</span>
    );
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {unavailable.map(({ status, count }) => (
        <span
          key={status}
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap ${unitStatusBadgeClass(status)}`}
        >
          {count} {UNIT_STATUS_LABELS[status].toLowerCase()}
        </span>
      ))}
    </div>
  );
}

function EquipmentRowSkeleton({ variant }: { variant: "active" | "archived" }) {
  if (variant === "active") {
    return (
      <tr className="border-b border-border last:border-0">
        <td className="px-6 py-4">
          <Skeleton className="h-8 w-10" />
        </td>
        <td className="px-6 py-4">
          <Skeleton className="h-4 w-36" />
        </td>
        <td className="px-6 py-4">
          <Skeleton className="h-4 w-24" />
        </td>
        <td className="px-6 py-4">
          <div className="flex justify-end">
            <Skeleton className="h-4 w-6" />
          </div>
        </td>
        <td className="px-6 py-4">
          <div className="flex justify-end">
            <Skeleton className="h-4 w-6" />
          </div>
        </td>
        <td className="px-6 py-4">
          <div className="flex flex-wrap gap-1.5">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-24 rounded-full" />
          </div>
        </td>
        <td className="px-6 py-4">
          <div className="flex justify-end">
            <Skeleton className="h-4 w-20" />
          </div>
        </td>
        <td className="px-6 py-4">
          <Skeleton className="h-5 w-16 rounded-full" />
        </td>
        <td className="px-6 py-4">
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-12 rounded-lg" />
            <Skeleton className="h-7 w-12 rounded-lg" />
            <Skeleton className="h-7 w-14 rounded-lg" />
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className="border-b border-border last:border-0">
      <td className="px-6 py-4">
        <Skeleton className="h-8 w-10" />
      </td>
      <td className="px-6 py-4">
        <Skeleton className="h-4 w-36" />
      </td>
      <td className="px-6 py-4">
        <Skeleton className="h-4 w-24" />
      </td>
      <td className="px-6 py-4">
        <div className="flex justify-end">
          <Skeleton className="h-4 w-6" />
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex flex-wrap gap-1.5">
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex justify-end">
          <Skeleton className="h-4 w-20" />
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-12 rounded-lg" />
          <Skeleton className="h-7 w-16 rounded-lg" />
        </div>
      </td>
    </tr>
  );
}

export function EquipmentTab({
  items,
  units,
  onView,
  onEdit,
}: {
  items: AdminEquipment[];
  units: AdminEquipmentUnit[];
  onView: (item: AdminEquipment) => void;
  onEdit: (item: AdminEquipment) => void;
}) {
  const [confirming, setConfirming] = useState<AdminEquipment | null>(null);
  const [pending, setPending] = useState<PendingArchive | null>(null);
  const [actionError, setActionError] = useState<ArchiveError | null>(null);

  const unitsByEquipment = new Map<string, AdminEquipmentUnit[]>();
  for (const unit of units) {
    const list = unitsByEquipment.get(unit.equipment_id);
    if (list) list.push(unit);
    else unitsByEquipment.set(unit.equipment_id, [unit]);
  }

  const requestArchive = (item: AdminEquipment) => {
    setActionError(null);
    setConfirming(item);
  };

  const handleConfirmArchive = async () => {
    if (!confirming) return;

    const item = confirming;
    setConfirming(null);
    setPending({ id: item.id, name: item.name, archived: item.archived });
    setActionError(null);

    const fd = new FormData();
    fd.set("id", item.id);

    try {
      const action = item.archived ? restoreEquipment : archiveEquipment;
      const result = await action(null, fd);
      if (result.error) {
        setActionError({ name: item.name, message: result.error });
      }
    } catch {
      setActionError({
        name: item.name,
        message: item.archived
          ? "Unable to unarchive the equipment. Please try again."
          : "Unable to archive the equipment. Please try again.",
      });
    } finally {
      setPending((current) => (current?.id === item.id ? null : current));
    }
  };

  const activeItems = items.filter((i) => !i.archived);
  const archivedItems = items.filter((i) => i.archived);

  return (
    <div className="space-y-8" aria-busy={pending !== null}>
      {pending ? (
        <p role="status" className="sr-only">
          {pending.archived
            ? `Unarchiving ${pending.name}…`
            : `Archiving ${pending.name}…`}
        </p>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <p>
            <span className="font-semibold">{actionError.name}</span>:{" "}
            {actionError.message}
          </p>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="rounded-lg px-2 py-1 text-xs font-semibold underline-offset-2 hover:underline"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {activeItems.length === 0 ? (
        <p className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          No active equipment yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
            <caption className="sr-only">Active rental equipment</caption>
            <thead>
              <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                <th scope="col" className="px-6 py-3 w-16">
                  Image
                </th>
                <th scope="col" className="px-6 py-3">
                  Equipment Name
                </th>
                <th scope="col" className="px-6 py-3">
                  Category
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Total Stock
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Available Stock
                </th>
                <th scope="col" className="px-6 py-3">
                  Unavailable Units
                </th>
                <th scope="col" className="px-6 py-3 text-right">
                  Rental Price/Day
                </th>
                <th scope="col" className="px-6 py-3">
                  Status
                </th>
                <th scope="col" className="px-6 py-3">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {activeItems.map((item) => {
                if (pending?.id === item.id) {
                  return (
                    <EquipmentRowSkeleton key={item.id} variant="active" />
                  );
                }

                const summary = summarizeUnits(
                  unitsByEquipment.get(item.id) ?? [],
                );
                return (
                  <tr
                    key={item.id}
                    className="border-b border-border last:border-0 align-top"
                  >
                    <td className="px-6 py-4">
                      {item.image_url ? (
                        <Image
                          src={item.image_url}
                          alt={item.name}
                          width={40}
                          height={32}
                          className="h-8 w-10 rounded object-cover border border-border"
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold">{item.name}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium">
                        {item.equipment_categories?.name ?? "—"}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">
                        {summary.total}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">
                        {summary.available}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <UnavailableUnitsCell summary={summary} />
                    </td>
                    <td className="px-6 py-4 text-right">
                      {formatCurrency(item.price_per_day)}
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent">
                        Active
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onView(item)}
                          title="View equipment"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                        >
                          View
                        </button>
                        <button
                          onClick={() => onEdit(item)}
                          title="Edit equipment"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => requestArchive(item)}
                          disabled={pending !== null}
                          title="Archive equipment"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium bg-destructive text-white border border-destructive transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {archivedItems.length > 0 && (
        <section className="mt-8">
          <h2 className="text-[12px] font-semibold tracking-[0.16em] text-muted-foreground uppercase mb-4">
            Archived equipment
          </h2>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <caption className="sr-only">Archived equipment</caption>
              <thead>
                <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  <th scope="col" className="px-6 py-3 w-16">
                    Image
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Equipment Name
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Category
                  </th>
                  <th scope="col" className="px-6 py-3 text-right">
                    Total Stock
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Unavailable Units
                  </th>
                  <th scope="col" className="px-6 py-3 text-right">
                    Rental Price/Day
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {archivedItems.map((item) => {
                  if (pending?.id === item.id) {
                    return (
                      <EquipmentRowSkeleton key={item.id} variant="archived" />
                    );
                  }

                  const summary = summarizeUnits(
                    unitsByEquipment.get(item.id) ?? [],
                  );
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-border last:border-0 align-top"
                    >
                      <td className="px-6 py-4">
                        {item.image_url ? (
                          <Image
                            src={item.image_url}
                            alt={item.name}
                            width={40}
                            height={32}
                            className="h-8 w-10 rounded object-cover border border-border opacity-50"
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground opacity-50">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-muted-foreground line-through">
                          {item.name}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-muted-foreground line-through">
                          {item.equipment_categories?.name ?? "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-muted-foreground line-through font-semibold">
                          {summary.total}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <UnavailableUnitsCell summary={summary} />
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-muted-foreground line-through">
                          {formatCurrency(item.price_per_day)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onView(item)}
                            title="View equipment"
                            className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                          >
                            View
                          </button>
                          <button
                            onClick={() => requestArchive(item)}
                            disabled={pending !== null}
                            title="Unarchive equipment"
                            className="rounded-lg px-3 py-1.5 text-xs font-medium bg-accent text-accent-foreground border border-accent transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            Unarchive
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {confirming ? (
        <ConfirmArchiveModal
          equipment={confirming}
          onCancel={() => setConfirming(null)}
          onConfirm={handleConfirmArchive}
        />
      ) : null}
    </div>
  );
}
