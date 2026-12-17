"use client";

import Image from "next/image";
import { useState } from "react";
import { archiveEquipment, restoreEquipment } from "@/app/admin/equipment/action";

type EquipmentItem = {
  id: string;
  name: string;
  serial_number: string;
  price_per_day: number;
  deprecated_value: number;
  stock: number;
  image_url: string | null;
  archived: boolean;
  category_id: string;
  equipment_categories: { name: string } | null;
};

type ArchiveToggleResult = {
  id: string;
  name: string;
  archived: boolean;
  success: boolean;
  error: string | null;
};

export function EquipmentTab({
  items,
  onAdd,
  onEdit,
}: {
  items: EquipmentItem[];
  onAdd: () => void;
  onEdit: (item: EquipmentItem) => void;
}) {
  const [archiveResults, setArchiveResults] = useState<Record<string, ArchiveToggleResult>>({});

  const formatCurrency = (value: number | null): string => {
    if (value === null || value === undefined) return "—";
    return new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const handleArchive = async (item: EquipmentItem) => {
    setArchiveResults((prev) => ({
      ...prev,
      [item.id]: { id: item.id, name: item.name, archived: item.archived, success: false, error: null },
    }));

    const action = item.archived ? restoreEquipment : archiveEquipment;
    const result = await action(null, (() => {
      const fd = new FormData();
      fd.set("id", item.id);
      return fd;
    })());

    if (result.error) {
      setArchiveResults((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id]!, success: false, error: result.error },
      }));
    } else {
      setArchiveResults((prev) => ({
        ...prev,
        [item.id]: { ...prev[item.id]!, success: true, error: null },
      }));
    }
  };

  const activeItems = items.filter((i) => !i.archived);
  const archivedItems = items.filter((i) => i.archived);

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4 mb-2">
        <div>
          <h2 className="text-[12px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
            Active equipment
          </h2>
          <p className="text-xs text-muted-foreground">
            {activeItems.length} item{activeItems.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          + Add Equipment
        </button>
      </div>

      {activeItems.length === 0 ? (
        <p className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          No active equipment yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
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
                const result = archiveResults[item.id];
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
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.serial_number}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium">
                        {item.equipment_categories?.name ?? "—"}
                      </p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">
                        {item.stock}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <span className="font-semibold text-foreground">
                        {item.stock}
                      </span>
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
                          onClick={() => onEdit(item)}
                          title="View equipment"
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted transition-colors"
                        >
                          View
                        </button>
                        <button
                          onClick={() => handleArchive(item)}
                          disabled={result?.success === false || !!result?.error}
                          title={item.archived ? "Unarchive equipment" : "Archive equipment"}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60 ${
                            item.archived
                              ? "bg-accent text-accent-foreground border border-accent"
                              : "bg-destructive text-white border border-destructive"
                          }`}
                        >
                          {item.archived ? "Unarchive" : "Archive"}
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
            <table className="w-full min-w-[900px] border-collapse text-left text-sm">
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
                    Rental Price/Day
                  </th>
                  <th scope="col" className="px-6 py-3">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {archivedItems.map((item) => {
                  const result = archiveResults[item.id];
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
                          <span className="text-xs text-muted-foreground opacity-50">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-muted-foreground line-through">
                          {item.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground opacity-50 line-through">
                          {item.serial_number}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-muted-foreground line-through">
                          {item.equipment_categories?.name ?? "—"}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-muted-foreground line-through font-semibold">
                          {item.stock}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="text-muted-foreground line-through">
                          {formatCurrency(item.price_per_day)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onEdit(item)}
                            title="View equipment"
                            className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground opacity-50 hover:bg-muted transition-colors disabled:opacity-100"
                            disabled
                          >
                            View
                          </button>
                          <button
                            onClick={() => handleArchive(item)}
                            disabled={result?.success === false || !!result?.error}
                            title="Unarchive equipment"
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-opacity hover:opacity-90 disabled:opacity-60 ${
                              result?.error
                                ? "bg-destructive text-white border border-destructive opacity-50"
                                : "bg-accent text-accent-foreground border border-accent"
                            }`}
                          >
                            {result?.error ? "Failed" : "Unarchive"}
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
    </div>
  );
}
