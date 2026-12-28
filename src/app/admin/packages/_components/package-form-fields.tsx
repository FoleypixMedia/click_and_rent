"use client";

import { useId, useRef, useState } from "react";
import type { PackageState } from "@/app/admin/packages/action";
import {
  equipmentFieldErrorKey,
  serviceFieldErrorKey,
} from "@/lib/packages/validation";
import {
  Field,
  inputClass,
  textareaClass,
} from "@/components/admin/form-field";
import type { PackageEquipmentOption } from "../types";

export type PackageFormInitial = {
  name: string;
  price: string;
  active: boolean;
  services: Array<{ title: string; description: string }>;
  equipment: Array<{ equipmentId: string; quantity: string }>;
};

type ServiceRow = {
  key: string;
  title: string;
  description: string;
};

type EquipmentRow = {
  key: string;
  equipmentId: string;
  quantity: string;
};

const addRowButtonClass =
  "inline-flex h-8 items-center justify-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";

const removeRowButtonClass =
  "rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Shared add/edit package form body.
 *
 * Dynamic service and equipment rows are controlled here so admins can add or
 * remove lines without losing typed data when the server action returns field
 * errors. Inputs use repeated names in DOM order; the server action reads
 * `getAll` and pairs service/equipment fields by index.
 */
export function PackageFormFields({
  state,
  equipment,
  initial,
}: {
  state: PackageState | null;
  equipment: PackageEquipmentOption[];
  initial: PackageFormInitial;
}) {
  const idPrefix = useId();
  const nextRowKey = useRef(0);
  const makeKey = (kind: "service" | "equipment") =>
    `${idPrefix}-${kind}-${nextRowKey.current++}`;

  const [name, setName] = useState(initial.name);
  const [price, setPrice] = useState(initial.price);
  const [active, setActive] = useState(initial.active);
  const [services, setServices] = useState<ServiceRow[]>(() =>
    initial.services.map((service, index) => ({
      key: `${idPrefix}-service-init-${index}`,
      title: service.title,
      description: service.description,
    })),
  );
  const [requirements, setRequirements] = useState<EquipmentRow[]>(() =>
    initial.equipment.map((requirement, index) => ({
      key: `${idPrefix}-equipment-init-${index}`,
      equipmentId: requirement.equipmentId,
      quantity: requirement.quantity,
    })),
  );

  const addService = () => {
    setServices((current) => [
      ...current,
      { key: makeKey("service"), title: "", description: "" },
    ]);
  };

  const updateService = (
    key: string,
    field: "title" | "description",
    value: string,
  ) => {
    setServices((current) =>
      current.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );
  };

  const removeService = (key: string) => {
    setServices((current) =>
      current.length > 1 ? current.filter((row) => row.key !== key) : current,
    );
  };

  const addRequirement = () => {
    setRequirements((current) => [
      ...current,
      { key: makeKey("equipment"), equipmentId: "", quantity: "1" },
    ]);
  };

  const updateRequirement = (
    key: string,
    field: "equipmentId" | "quantity",
    value: string,
  ) => {
    setRequirements((current) =>
      current.map((row) =>
        row.key === key ? { ...row, [field]: value } : row,
      ),
    );
  };

  const removeRequirement = (key: string) => {
    setRequirements((current) =>
      current.length > 1
        ? current.filter((row) => row.key !== key)
        : current,
    );
  };

  const hasActiveEquipment = equipment.some((option) => !option.archived);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field
          id={`${idPrefix}-name`}
          label="Package name"
          error={state?.fieldErrors?.name}
        >
          <input
            id={`${idPrefix}-name`}
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            maxLength={100}
            placeholder="e.g. Wedding Coverage"
            className={inputClass}
          />
        </Field>

        <Field
          id={`${idPrefix}-price`}
          label="Package price (₱)"
          error={state?.fieldErrors?.price}
        >
          <input
            id={`${idPrefix}-price`}
            name="price"
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            required
            placeholder="0.00"
            className={inputClass}
          />
        </Field>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          Customer visibility
        </span>
        <input type="hidden" name="active" value={active ? "true" : "false"} />
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="h-4 w-4 rounded border-border"
          />
          Active — show this package to customers
        </label>
        <p className="text-[11px] text-muted-foreground">
          Inactive packages stay editable but are hidden from customers.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-background/40">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-foreground uppercase">
              Included services
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              At least one service is required; order is preserved.
            </p>
          </div>
          <button
            type="button"
            onClick={addService}
            className={addRowButtonClass}
          >
            Add service
          </button>
        </header>

        <div className="space-y-3 px-4 py-4">
          {state?.fieldErrors?.services ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.fieldErrors.services}
            </p>
          ) : null}

          {services.map((service, index) => {
            const titleError =
              state?.fieldErrors?.[serviceFieldErrorKey(index, "title")];
            const descriptionError =
              state?.fieldErrors?.[
                serviceFieldErrorKey(index, "description")
              ];

            return (
              <div
                key={service.key}
                className="rounded-lg border border-border bg-card p-3"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Service {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeService(service.key)}
                    disabled={services.length <= 1}
                    title="Remove service"
                    className={removeRowButtonClass}
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <Field
                    id={`${service.key}-title`}
                    label="Service title"
                    error={titleError}
                  >
                    <input
                      id={`${service.key}-title`}
                      name="serviceTitle"
                      value={service.title}
                      onChange={(event) =>
                        updateService(service.key, "title", event.target.value)
                      }
                      required
                      maxLength={100}
                      placeholder="e.g. Photography coverage"
                      className={inputClass}
                    />
                  </Field>

                  <Field
                    id={`${service.key}-description`}
                    label="Description (optional)"
                    error={descriptionError}
                  >
                    <textarea
                      id={`${service.key}-description`}
                      name="serviceDescription"
                      value={service.description}
                      onChange={(event) =>
                        updateService(
                          service.key,
                          "description",
                          event.target.value,
                        )
                      }
                      rows={2}
                      maxLength={500}
                      placeholder="e.g. Six hours, two shooters"
                      className={textareaClass}
                    />
                  </Field>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-background/40">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h3 className="text-[11px] font-semibold tracking-[0.18em] text-foreground uppercase">
              Equipment requirements
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Shared rental inventory; each model may appear once.
            </p>
          </div>
          <button
            type="button"
            onClick={addRequirement}
            disabled={!hasActiveEquipment}
            className={addRowButtonClass}
          >
            Add equipment
          </button>
        </header>

        <div className="space-y-3 px-4 py-4">
          {!hasActiveEquipment ? (
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              No active equipment models are available. Add or unarchive
              equipment before adding requirements.
            </p>
          ) : null}

          {state?.fieldErrors?.equipment ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {state.fieldErrors.equipment}
            </p>
          ) : null}

          {requirements.map((requirement, index) => {
            const equipmentIdError =
              state?.fieldErrors?.[
                equipmentFieldErrorKey(index, "equipmentId")
              ];
            const quantityError =
              state?.fieldErrors?.[equipmentFieldErrorKey(index, "quantity")];

            // Archived models stay hidden from the picker unless this row
            // already links to one, so the admin can see and replace it.
            const options = equipment.filter(
              (option) =>
                !option.archived || option.id === requirement.equipmentId,
            );
            const selectedOption = equipment.find(
              (option) => option.id === requirement.equipmentId,
            );
            const selectedIsArchived = selectedOption?.archived ?? false;
            const selectedHasOption = options.some(
              (option) => option.id === requirement.equipmentId,
            );

            return (
              <div
                key={requirement.key}
                className="rounded-lg border border-border bg-card p-3"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Requirement {index + 1}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeRequirement(requirement.key)}
                    disabled={requirements.length <= 1}
                    title="Remove equipment requirement"
                    className={removeRowButtonClass}
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
                  <Field
                    id={`${requirement.key}-equipment`}
                    label="Equipment model"
                    error={equipmentIdError}
                  >
                    <select
                      id={`${requirement.key}-equipment`}
                      name="equipmentId"
                      value={requirement.equipmentId}
                      onChange={(event) =>
                        updateRequirement(
                          requirement.key,
                          "equipmentId",
                          event.target.value,
                        )
                      }
                      required
                      className={inputClass}
                    >
                      <option value="">Choose equipment</option>
                      {!selectedHasOption && requirement.equipmentId ? (
                        <option value={requirement.equipmentId}>
                          Unavailable equipment
                        </option>
                      ) : null}
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name}
                          {option.archived ? " (archived)" : ""}
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field
                    id={`${requirement.key}-quantity`}
                    label="Quantity"
                    error={quantityError}
                  >
                    <input
                      id={`${requirement.key}-quantity`}
                      name="equipmentQuantity"
                      type="number"
                      min="1"
                      step="1"
                      value={requirement.quantity}
                      onChange={(event) =>
                        updateRequirement(
                          requirement.key,
                          "quantity",
                          event.target.value,
                        )
                      }
                      required
                      className={inputClass}
                    />
                  </Field>
                </div>

                {selectedIsArchived ? (
                  <p
                    role="alert"
                    className="mt-2 text-xs text-destructive"
                  >
                    This equipment model is archived. Replace or remove it
                    before saving.
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
