"use client";

import Image from "next/image";
import { useActionState, useId } from "react";
import {
  changeEquipmentUnitStatus,
  registerEquipmentUnit,
  updateEquipmentUnitSerial,
  type UnitState,
} from "@/app/admin/equipment/unit-action";
import { Modal } from "@/components/admin/modal";
import {
  Field,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/admin/form-field";
import { formatCurrency, formatDateTime } from "@/lib/equipment/format";
import {
  MARKABLE_UNIT_STATUSES,
  UNIT_STATUSES,
  UNIT_STATUS_LABELS,
  describeUnitChange,
  summarizeUnits,
  unitStatusBadgeClass,
} from "@/lib/equipment/units";
import type {
  AdminEquipment,
  AdminEquipmentUnit,
  AdminUnitEvent,
} from "@/app/admin/equipment/types";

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

function RegisterUnitForm({ equipmentId }: { equipmentId: string }) {
  const [state, formAction, isPending] = useActionState<
    UnitState | null,
    FormData
  >(registerEquipmentUnit, null);
  const serialId = useId();
  const hasSerialError = Boolean(state?.fieldErrors?.serialNumber);

  return (
    <form
      key={state?.data?.id ?? "new-unit"}
      action={formAction}
      className="space-y-2"
    >
      <input type="hidden" name="equipmentId" value={equipmentId} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Field
            id={serialId}
            label="Serial number"
            error={state?.fieldErrors?.serialNumber}
          >
            <input
              id={serialId}
              name="serialNumber"
              required
              maxLength={100}
              placeholder="Manufacturer serial"
              className={`${inputClass} font-mono`}
            />
          </Field>
        </div>
        <button
          type="submit"
          disabled={isPending}
          className={primaryButtonClass}
        >
          {isPending ? "Registering…" : "Register Unit"}
        </button>
      </div>
      {state?.error && !hasSerialError ? (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      ) : null}
      {state?.data ? (
        <p role="status" className="text-xs text-accent">
          Unit <span className="font-mono">{state.data.serialNumber}</span>{" "}
          registered.
        </p>
      ) : null}
    </form>
  );
}

function EditSerialForm({ unit }: { unit: AdminEquipmentUnit }) {
  const [state, formAction, isPending] = useActionState<
    UnitState | null,
    FormData
  >(updateEquipmentUnitSerial, null);
  const serialId = useId();
  const hasSerialError = Boolean(state?.fieldErrors?.serialNumber);

  return (
    <details className="mt-3">
      <summary className="cursor-pointer text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase select-none">
        Edit serial
      </summary>
      <form action={formAction} className="mt-2 space-y-2">
        <input type="hidden" name="unitId" value={unit.id} />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <Field
              id={serialId}
              label="Serial number"
              error={state?.fieldErrors?.serialNumber}
            >
              <input
                key={unit.serial_number}
                id={serialId}
                name="serialNumber"
                defaultValue={unit.serial_number}
                required
                maxLength={100}
                className={`${inputClass} font-mono`}
              />
            </Field>
          </div>
          <button
            type="submit"
            disabled={isPending}
            className={secondaryButtonClass}
          >
            {isPending ? "Saving…" : "Save Serial"}
          </button>
        </div>
        {state?.error && !hasSerialError ? (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        ) : null}
        {state?.data ? (
          <p role="status" className="text-xs text-accent">
            Serial saved as{" "}
            <span className="font-mono">{state.data.serialNumber}</span>.
          </p>
        ) : null}
      </form>
    </details>
  );
}

function UnitRow({
  unit,
  events,
}: {
  unit: AdminEquipmentUnit;
  events: AdminUnitEvent[];
}) {
  const [state, formAction, isPending] = useActionState<
    UnitState | null,
    FormData
  >(changeEquipmentUnitStatus, null);
  const statusId = useId();
  const noteId = useId();
  const hasShownFieldError = Boolean(
    state?.fieldErrors?.status ||
      state?.fieldErrors?.unitId ||
      state?.fieldErrors?.note,
  );

  return (
    <li className="rounded-lg border border-border bg-card/60 px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold break-all text-foreground">
            {unit.serial_number}
          </p>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${unitStatusBadgeClass(unit.status)}`}
        >
          {UNIT_STATUS_LABELS[unit.status]}
        </span>
      </div>

      <form action={formAction} className="mt-3 space-y-2">
        <input type="hidden" name="unitId" value={unit.id} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto] sm:items-end">
          <Field
            id={statusId}
            label="Status"
            error={state?.fieldErrors?.status}
          >
            <select
              key={unit.status}
              id={statusId}
              name="status"
              defaultValue={unit.status}
              className={inputClass}
            >
              {UNIT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {UNIT_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id={noteId}
            label="Note (optional)"
            error={state?.fieldErrors?.note}
          >
            <input
              id={noteId}
              name="note"
              maxLength={500}
              placeholder="Reason for change"
              className={inputClass}
            />
          </Field>
          <button
            type="submit"
            disabled={isPending}
            className={secondaryButtonClass}
          >
            {isPending ? "Updating…" : "Update Status"}
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Quick mark
          </span>
          {MARKABLE_UNIT_STATUSES.map((status) => (
            <button
              key={status}
              type="submit"
              name="quickStatus"
              value={status}
              disabled={isPending || unit.status === status}
              title={`Mark ${unit.serial_number} as ${UNIT_STATUS_LABELS[status].toLowerCase()}`}
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40 ${unitStatusBadgeClass(status)}`}
            >
              Mark as {UNIT_STATUS_LABELS[status].toLowerCase()}
            </button>
          ))}
        </div>
        {state?.error && !hasShownFieldError ? (
          <p role="alert" className="text-xs text-destructive">
            {state.error}
          </p>
        ) : null}
        {state?.data ? (
          <p role="status" className="text-xs text-accent">
            <span className="font-mono">{state.data.serialNumber}</span> is now{" "}
            {UNIT_STATUS_LABELS[state.data.status].toLowerCase()}.
          </p>
        ) : null}
      </form>

      <EditSerialForm unit={unit} />

      {events.length > 0 ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase select-none">
            History ({events.length})
          </summary>
          <ol className="mt-2 space-y-1.5 border-l border-border pl-3">
            {events.map((event) => (
              <li key={event.id} className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {describeUnitChange(event.from_status, event.to_status)}
                </span>{" "}
                · {formatDateTime(event.created_at)} · {event.actor_name}
                {event.note ? (
                  <span className="block break-words">“{event.note}”</span>
                ) : null}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
    </li>
  );
}

export function ViewEquipmentModal({
  equipment,
  units,
  events,
  onClose,
  onEdit,
}: {
  equipment: AdminEquipment;
  units: AdminEquipmentUnit[];
  events: AdminUnitEvent[];
  onClose: () => void;
  onEdit: () => void;
}) {
  const categoryName = equipment.equipment_categories?.name ?? "Uncategorised";
  const summary = summarizeUnits(units);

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
          <StatCard label="Available units" value={String(summary.available)} />
          <StatCard
            label="Rental price / day"
            value={formatCurrency(equipment.price_per_day)}
          />
        </div>

        <section className="rounded-xl border border-border bg-background/40">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-foreground uppercase">
              Units
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {summary.total} {summary.total === 1 ? "unit" : "units"}
              </span>
              {UNIT_STATUSES.filter((status) => summary[status] > 0).map(
                (status) => (
                  <span
                    key={status}
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-medium ${unitStatusBadgeClass(status)}`}
                  >
                    {summary[status]}{" "}
                    {UNIT_STATUS_LABELS[status].toLowerCase()}
                  </span>
                ),
              )}
            </div>
          </header>

          <div className="space-y-4 px-4 py-4">
            <RegisterUnitForm equipmentId={equipment.id} />

            {units.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-xs text-muted-foreground">
                No physical units registered yet. Register a unit by its serial
                number to track its lifecycle.
              </p>
            ) : (
              <ul className="space-y-3">
                {units.map((unit) => (
                  <UnitRow
                    key={unit.id}
                    unit={unit}
                    events={events.filter(
                      (event) => event.unit_id === unit.id,
                    )}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>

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
            Per-serial automated depreciation — original SRP, release year and
            category rates — is planned for a future sprint.
          </p>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-border bg-muted px-3 py-1 text-xs text-muted-foreground">
            {categoryName}
          </span>
        </div>
      </div>
    </Modal>
  );
}
