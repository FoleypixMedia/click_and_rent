"use client";

import Image from "next/image";
import { useState } from "react";
import { archiveEquipment, restoreEquipment } from "@/app/admin/equipment/action";
import { formatCurrency } from "@/lib/equipment/format";
import { summarizeUnits } from "@/lib/equipment/units";
import type { AdminEquipment, AdminEquipmentUnit } from "../types";

type ArchiveToggleResult = {
  id: string;
  name: string;
  archived: boolean;
  success: boolean;
  error: string | null;
};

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
  const [archiveResults, setArchiveResults] = useState<Record<string, ArchiveToggleResult>>({});

  const unitsByEquipment = new Map<string, AdminEquipmentUnit[]>();
  for (const unit of units) {
    const list = unitsByEquipment.get(unit.equipment_id);
    if (list) list.push(unit);
    else unitsByEquipment.set(unit.equipment_id, [unit]);
  }

  const handleArchive = async (item: AdminEquipment) => {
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
                const summary = summarizeUnits(unitsByEquipment.get(item.id) ?? []);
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
                          onClick={() => handleArchive(item)}
                          disabled={result?.success === false || !!result?.error}
                          title="Archive equipment"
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
                  const summary = summarizeUnits(unitsByEquipment.get(item.id) ?? []);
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
