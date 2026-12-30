"use client";

import { useState } from "react";
import { setPackageActive } from "@/app/admin/packages/action";
import { Skeleton } from "@/components/feedback/skeleton";
import { formatPackagePrice } from "@/lib/packages/format";
import { ConfirmPackageStatusModal } from "../modals/confirm-package-status-modal";
import type { AdminServicePackage } from "../../types";

type PendingStatus = {
  id: string;
  name: string;
  active: boolean;
};

type ActionError = {
  name: string;
  message: string;
};

const rowActionClass =
  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

function PackageRowSkeleton({ tabs }: { tabs: number }) {
  return (
    <tr className="border-b border-border last:border-0">
      <td className="px-6 py-4">
        <Skeleton className="h-4 w-40" />
      </td>
      <td className="px-6 py-4">
        <Skeleton className="h-4 w-24" />
      </td>
      {Array.from({ length: tabs }).map((_, index) => (
        <td key={index} className="px-6 py-4">
          <div className="space-y-1.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
        </td>
      ))}
      <td className="px-6 py-4">
        <Skeleton className="h-5 w-16 rounded-full" />
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-12 rounded-lg" />
          <Skeleton className="h-7 w-20 rounded-lg" />
        </div>
      </td>
    </tr>
  );
}

function ServiceSummary({
  servicePackage,
}: {
  servicePackage: AdminServicePackage;
}) {
  return (
    <ul className="space-y-1.5">
      {servicePackage.service_package_services.map((service) => (
        <li key={service.id}>
          <p className="font-medium text-foreground">{service.title}</p>
          {service.description ? (
            <p className="text-xs text-muted-foreground">
              {service.description}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function EquipmentSummary({
  servicePackage,
}: {
  servicePackage: AdminServicePackage;
}) {
  return (
    <ul className="space-y-1.5">
      {servicePackage.service_package_equipment.map((requirement) => {
        const archived =
          requirement.equipment === null || requirement.equipment.archived;
        return (
          <li
            key={requirement.equipment_id}
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="font-medium text-foreground">
              {requirement.equipment?.name ?? "Unavailable equipment"} ×
              {requirement.quantity}
            </span>
            {archived ? (
              <span className="inline-flex items-center rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                Archived equipment
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function PackageTable({
  packages,
  caption,
  pending,
  onEdit,
  onRequestToggle,
}: {
  packages: AdminServicePackage[];
  caption: string;
  pending: PendingStatus | null;
  onEdit: (servicePackage: AdminServicePackage) => void;
  onRequestToggle: (servicePackage: AdminServicePackage) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[980px] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            <th scope="col" className="px-6 py-3">
              Package Name
            </th>
            <th scope="col" className="px-6 py-3 text-right">
              Price
            </th>
            <th scope="col" className="px-6 py-3">
              Included Services
            </th>
            <th scope="col" className="px-6 py-3">
              Equipment Requirements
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
          {packages.map((servicePackage) => {
            if (pending?.id === servicePackage.id) {
              return <PackageRowSkeleton key={servicePackage.id} tabs={2} />;
            }

            const archivedCount =
              servicePackage.service_package_equipment.filter(
                (requirement) =>
                  requirement.equipment === null ||
                  requirement.equipment.archived,
              ).length;

            return (
              <tr
                key={servicePackage.id}
                className="border-b border-border last:border-0 align-top"
              >
                <td className="px-6 py-4">
                  <p className="font-semibold">{servicePackage.name}</p>
                </td>
                <td className="px-6 py-4 text-right whitespace-nowrap">
                  <span className="font-semibold text-foreground">
                    {formatPackagePrice(servicePackage.price)}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <ServiceSummary servicePackage={servicePackage} />
                </td>
                <td className="px-6 py-4">
                  <EquipmentSummary servicePackage={servicePackage} />
                  {!servicePackage.active && archivedCount > 0 ? (
                    <p className="mt-2 text-xs text-destructive">
                      Replace archived equipment before activating.
                    </p>
                  ) : null}
                </td>
                <td className="px-6 py-4">
                  {servicePackage.active ? (
                    <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs font-medium text-accent">
                      Active
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      Inactive
                    </span>
                  )}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onEdit(servicePackage)}
                      disabled={pending !== null}
                      title="Edit package"
                      className={`${rowActionClass} text-muted-foreground hover:bg-muted`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestToggle(servicePackage)}
                      disabled={pending !== null}
                      title={
                        servicePackage.active
                          ? "Deactivate package"
                          : "Activate package"
                      }
                      className={
                        servicePackage.active
                          ? `${rowActionClass} border border-destructive bg-destructive text-white hover:opacity-90`
                          : `${rowActionClass} border border-accent bg-accent text-accent-foreground hover:opacity-90`
                      }
                    >
                      {servicePackage.active ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PackagesTab({
  items,
  onEdit,
}: {
  items: AdminServicePackage[];
  onEdit: (servicePackage: AdminServicePackage) => void;
}) {
  const [confirming, setConfirming] = useState<AdminServicePackage | null>(
    null,
  );
  const [pending, setPending] = useState<PendingStatus | null>(null);
  const [actionError, setActionError] = useState<ActionError | null>(null);

  const requestToggle = (servicePackage: AdminServicePackage) => {
    setActionError(null);
    setConfirming(servicePackage);
  };

  const handleConfirmToggle = async () => {
    if (!confirming) return;

    const servicePackage = confirming;
    setConfirming(null);
    setPending({
      id: servicePackage.id,
      name: servicePackage.name,
      active: servicePackage.active,
    });
    setActionError(null);

    const fd = new FormData();
    fd.set("id", servicePackage.id);
    fd.set("active", servicePackage.active ? "false" : "true");

    try {
      const result = await setPackageActive(null, fd);
      if (result.error) {
        setActionError({ name: servicePackage.name, message: result.error });
      }
    } catch {
      setActionError({
        name: servicePackage.name,
        message: servicePackage.active
          ? "Unable to deactivate the service package. Please try again."
          : "Unable to activate the service package. Please try again.",
      });
    } finally {
      setPending((current) =>
        current?.id === servicePackage.id ? null : current,
      );
    }
  };

  const activeItems = items.filter((item) => item.active);
  const inactiveItems = items.filter((item) => !item.active);

  return (
    <div className="space-y-8" aria-busy={pending !== null}>
      {pending ? (
        <p role="status" className="sr-only">
          {pending.active
            ? `Deactivating ${pending.name}…`
            : `Activating ${pending.name}…`}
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

      <section>
        <h2 className="mb-4 text-[12px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Active packages
        </h2>
        {activeItems.length === 0 ? (
          <p className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
            No active packages yet.
          </p>
        ) : (
          <PackageTable
            packages={activeItems}
            caption="Active media service packages"
            pending={pending}
            onEdit={onEdit}
            onRequestToggle={requestToggle}
          />
        )}
      </section>

      {inactiveItems.length > 0 && (
        <section>
          <h2 className="mb-4 text-[12px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Inactive packages
          </h2>
          <PackageTable
            packages={inactiveItems}
            caption="Inactive media service packages"
            pending={pending}
            onEdit={onEdit}
            onRequestToggle={requestToggle}
          />
        </section>
      )}

      {confirming ? (
        <ConfirmPackageStatusModal
          servicePackage={confirming}
          onCancel={() => setConfirming(null)}
          onConfirm={handleConfirmToggle}
        />
      ) : null}
    </div>
  );
}
