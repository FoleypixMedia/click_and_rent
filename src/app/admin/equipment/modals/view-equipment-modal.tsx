"use client";

import Image from "next/image";
import { Modal } from "@/components/admin/modal";
import { primaryButtonClass, secondaryButtonClass } from "@/components/admin/form-field";
import { formatCurrency } from "@/lib/equipment/format";
import type { AdminEquipment } from "@/app/admin/equipment/types";

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background/40 px-3 py-2.5">
      <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

export function ViewEquipmentModal({
  equipment,
  onClose,
  onEdit,
}: {
  equipment: AdminEquipment;
  onClose: () => void;
  onEdit: () => void;
}) {
  const categoryName = equipment.equipment_categories?.name ?? "Uncategorised";

  return (
    <Modal
      eyebrow="Equipment details"
      title={equipment.name}
      onClose={onClose}
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryButtonClass}>
            Close
          </button>
          <button type="button" onClick={onEdit} className={primaryButtonClass}>
            Edit Equipment
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg border border-border bg-muted">
          {equipment.image_url ? (
            <Image
              src={equipment.image_url}
              alt={equipment.name}
              fill
              sizes="(max-width: 768px) 100vw, 640px"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                No image
              </span>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
              equipment.archived
                ? "border-border bg-muted text-muted-foreground"
                : "border-accent/40 bg-accent/10 text-accent"
            }`}
          >
            {equipment.archived ? "Archived" : "Active"}
          </span>
          <p className="text-sm text-muted-foreground">
            {equipment.description?.trim()
              ? equipment.description
              : "No description provided."}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard label="Category" value={categoryName} />
          <StatCard label="Total stock" value={String(equipment.stock)} />
          <StatCard
            label="Rental price / day"
            value={formatCurrency(equipment.price_per_day)}
          />
        </div>

        <section className="rounded-xl border border-border bg-background/40">
          <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-foreground uppercase">
              Value &amp; liability
            </h3>
            <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              Manual entry
            </span>
          </header>
          <div className="px-4 py-4">
            <StatCard
              label="Deprecated value"
              value={formatCurrency(equipment.deprecated_value)}
            />
          </div>
          <p className="px-4 pb-4 text-[11px] text-muted-foreground">
            Automated depreciation — original SRP, release year and category
            rates — is planned for a future sprint.
          </p>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
            {categoryName}
          </span>
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
            Serial: <span className="font-mono">{equipment.serial_number}</span>
          </span>
        </div>
      </div>
    </Modal>
  );
}
