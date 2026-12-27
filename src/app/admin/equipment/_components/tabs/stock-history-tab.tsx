"use client";

import { formatDateTime } from "@/lib/equipment/format";
import { describeUnitChange, unitStatusBadgeClass } from "@/lib/equipment/units";
import type { AdminUnitEvent } from "../../types";

export function StockHistoryTab({ events }: { events: AdminUnitEvent[] }) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card px-6 py-20 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-6 w-6 text-muted-foreground"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <path d="M3 10h18M8 2v4M16 2v4M13 20l-3 3-4-4M10 10l3 3" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-foreground">
          No unit lifecycle events yet
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Registering a physical unit by serial number or changing its status
          records a lifecycle entry here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {events.length} lifecycle {events.length === 1 ? "event" : "events"}{" "}
        recorded across all equipment, newest first.
      </p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[960px] border-collapse text-left text-sm">
          <caption className="sr-only">
            Equipment unit lifecycle log
          </caption>
          <thead>
            <tr className="border-b border-border text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              <th scope="col" className="px-6 py-3">
                When
              </th>
              <th scope="col" className="px-6 py-3">
                Serial
              </th>
              <th scope="col" className="px-6 py-3">
                Equipment
              </th>
              <th scope="col" className="px-6 py-3">
                Change
              </th>
              <th scope="col" className="px-6 py-3">
                By
              </th>
              <th scope="col" className="px-6 py-3">
                Note
              </th>
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr
                key={event.id}
                className="border-b border-border align-top last:border-0"
              >
                <td className="px-6 py-4 text-xs whitespace-nowrap text-muted-foreground">
                  {formatDateTime(event.created_at)}
                </td>
                <td className="px-6 py-4 font-mono text-xs break-all text-foreground">
                  {event.equipment_units?.serial_number ?? "—"}
                </td>
                <td className="px-6 py-4 font-medium text-foreground">
                  {event.equipment_units?.equipment?.name ?? "—"}
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${unitStatusBadgeClass(event.to_status)}`}
                  >
                    {describeUnitChange(event.from_status, event.to_status)}
                  </span>
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {event.actor_name}
                </td>
                <td className="px-6 py-4 text-muted-foreground">
                  {event.note ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
