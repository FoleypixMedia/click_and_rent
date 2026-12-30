# ADR-0008: Service package composition and admin writes

## Status
Accepted (2026-12-28). Amended by
[ADR-0009](0009-public-service-package-read-model.md) (2026-12-30): public
package browsing reads active packages through security-definer RPCs; `anon`
still has no direct table access.

## Context
SCRUM-33 requires admins to create and edit media service packages with a
name, price, included services and equipment requirements, and an active
state. Equipment availability must be shared with rental equipment, while
customer browsing, service booking submission, and shared-resource booking
enforcement are separate Sprint 4 stories (SCRUM-34/#49, #50, #51). The
existing admin equipment CRUD writes rows directly through the service-role
client, but a package is a header plus ordered child rows that must change
together and reference existing Equipment models.

## Decision
- **Header + owned service lines + equipment links.** `service_packages`
  holds a trimmed name (1–100 characters, unique on `lower(name)`), a
  non-negative `numeric(12,2)` price (up to `9999999999.99`), and an `active`
  flag defaulting to true. Included services are package-owned rows in
  `service_package_services` (required title ≤ 100, optional description
  ≤ 500 normalized to null, ordered by `sort_order`). Equipment requirements
  are ordered rows in `service_package_equipment` referencing `equipment(id)`
  with quantity ≥ 1 and uniqueness per `(package_id, equipment_id)`. At least
  one service and one equipment requirement are required. Packages are never
  hard-deleted; deactivation only flips `active`.
- **Single validation and atomic RPC writes.** `validate_service_package_input`
  is an internal security-definer helper shared by create/update. The
  service-role-only RPCs `create_service_package`, `update_service_package`,
  and `set_service_package_active` validate and write the header and ordered
  children in one transaction. Update fully replaces child rows while
  preserving submitted order.
- **Archived equipment handling.** Archived equipment is hidden from new
  picker selections, flagged on existing package links, and rejected on
  create, update (including saving an inactive package), and activation.
  Inactive packages remain editable.
- **Access (amended by ADR-0009).** RLS is enabled on all three tables.
  Authenticated customers can select only active packages and their child
  rows, admins can select all rows, `anon` has no direct table access, and no
  direct write policies or grants exist. Public customer browsing (#49) reads
  active packages through the security-definer read RPCs added in ADR-0009 so
  signed-out visitors never receive direct package/equipment table access or
  internal equipment columns; all writes stay on the service-role RPCs.
- **Admin surface.** `/admin/packages` mirrors Equipment admin: Active and
  Inactive tables, add/edit modals with dynamic service and equipment rows,
  archived-equipment warnings, confirmed Activate/Deactivate actions, and the
  sidebar **Packages** link. **Package Booking** remains a placeholder.
- **No booking enforcement yet.** Package equipment requirements are
  composition only; they do not create `equipment_reservations` rows or modify
  rental availability in this slice. Service bookings and shared-resource
  enforcement come with #50/#51.

## Alternatives considered
- **A general media services catalogue referenced by packages:** rejected for
  now — SCRUM-33 defines included services as package content with their own
  ordering and descriptions, and no requirement exists to reuse service lines
  across packages.
- **Direct service-role table writes from server actions as with equipment:**
  rejected because replacing ordered children and enforcing archived
  equipment in one transaction is safer and race-free inside RPCs.
- **Snapshotted equipment names/prices in package links:** rejected — links
  reference live Equipment models so the package shares rental inventory;
  archived links stay visible for editing and block activation.
- **Soft-deleting or physically deleting packages:** rejected — history and
  future service bookings must survive, so inactive packages are hidden and
  kept editable instead.
- **Enforcing package equipment availability now:** rejected — reservations
  are currently keyed to `rental_id`; service booking enforcement belongs
  with the service-booking and shared-resource stories (#50/#51).

## Consequences
- The catalog/composition foundation for media service packages exists with
  atomic admin writes and customer-safe active-only reads ready for #49.
- Service booking work (#50/#51) must add service booking tables, a
  service-booking reservation link, and availability enforcement against the
  same `equipment_units` ledger; package composition rows are not reservations.
- Archived equipment can leave an inactive package temporarily invalid for
  activation until an admin replaces or removes the link; active packages
  cannot be saved or activated with archived equipment.
- Tests cover package constraints, RPC behavior, archived equipment rules,
  RLS visibility, and the admin action/navigation flows.
