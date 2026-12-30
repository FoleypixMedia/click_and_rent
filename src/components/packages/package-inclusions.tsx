import type { PublicServicePackage } from "@/lib/packages/public";

/**
 * Shared customer-facing inclusions list used by package cards and details.
 *
 * Services and equipment requirements keep the database-defined order.
 */
export function PackageInclusions({
  servicePackage,
  columns = false,
}: {
  servicePackage: PublicServicePackage;
  columns?: boolean;
}) {
  return (
    <div className={columns ? "grid gap-8 sm:grid-cols-2" : "space-y-6"}>
      <section aria-label="Included services">
        <h3 className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Included services
        </h3>
        <ul className="mt-3 space-y-3">
          {servicePackage.services.map((service) => (
            <li key={service.id}>
              <p className="text-sm font-semibold text-foreground">
                {service.title}
              </p>
              {service.description ? (
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {service.description}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Equipment requirements">
        <h3 className="text-[11px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
          Equipment requirements
        </h3>
        <ul className="mt-3 space-y-2.5">
          {servicePackage.equipment.map((requirement) => (
            <li
              key={requirement.equipmentId}
              className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm"
            >
              <span className="font-semibold text-foreground">
                {requirement.name}
              </span>
              <span className="text-muted-foreground">
                × {requirement.quantity}
              </span>
              {requirement.archived ? (
                <span className="inline-flex items-center rounded-full border border-destructive/40 bg-destructive/10 px-2 py-0.5 text-[10px] font-semibold text-destructive">
                  Currently unavailable
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
