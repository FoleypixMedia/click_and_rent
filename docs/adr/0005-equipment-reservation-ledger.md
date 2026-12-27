# ADR-0005: Unit-level reservation ledger for equipment availability

## Status
Accepted (2026-12-20). Reservation ownership and booking-lifecycle RPCs are
updated by [ADR-0007](0007-rental-booking-submission-and-status-events.md).

## Context
SCRUM-25 requires availability to reflect confirmed and held reservations per
unit or quantity. The app previously had equipment models and physical units
but no reservation data. The revised ERD (a working guide, not a frozen
contract) separated rentals and service bookings with separate allocation
bridge tables (`RENTAL_ITEM_UNITS`, `SERVICE_BOOKING_EQUIPMENT_UNITS`). That
shape cannot enforce overlap across both sources with one database constraint,
so concurrent holds could double-book a unit.

## Decision
- Add one `equipment_reservations` table where each row claims one physical
  unit for one half-open window `[reserved_from, reserved_to)` on behalf of a
  source (`rental` or `service_booking`, via `source_type`/`source_id` until
  those parent tables exist).
- Enforce no overlapping active reservations (`held`, `confirmed`, `out`) per
  unit with a `btree_gist` exclusion constraint on
  `(equipment_unit_id =, tstzrange(reserved_from, reserved_to, '[)') &&)`.
- Require holds to have `hold_expires_at`; make expiry lazy (availability
  ignores lapsed holds, and hold creation marks stale rows `expired` before
  allocating). Terminal `released`/`cancelled`/`expired` rows do not block and
  clear expiry.
- Allocate specific units at hold time for a quantity; do not keep
  unallocated quantity reservations.
- Keep unit lifecycle status/stock separate from reservations: reservations
  do not mutate `equipment_units.status` or `equipment.stock`.
- Put writes behind service-role RPCs (`hold_equipment_units`,
  `hold_equipment_selection`, `confirm_equipment_reservations`,
  `confirm_equipment_selection`, `release_equipment_reservations`) and expose
  customer-safe aggregate counts only through `equipment_availability` and
  `equipment_selection_availability`. RLS lets admins read reservation rows and
  denies customers row access.
- Allocate a whole cart selection atomically at write time. The selection
  writers lock the target Equipment rows in sorted ID order (plus a per-source
  transaction advisory lock), clean lapsed holds, assign distinct available
  units for every requested quantity slot, and insert all lines in one
  transaction. Competing confirmations for the same limited stock serialize on
  the Equipment lock; the exclusion constraint remains the final backstop.

## Consequences
- Overlap protection holds even for direct SQL/service-role writes and
  concurrent requests, independent of booking type.
- The source reference is logical until Phase 3 creates `rentals` and
  `service_bookings`; that phase will replace it with real one-of foreign keys.
- Expired holds free availability without a cron job, but stale rows remain
  `held` until the next hold request or whole-selection write touches that
  model or source (unless a sweep is added later).
- Pickup (`confirmed` → `out`) is intentionally not in this migration; it
  belongs to the future booking/rental flow. `out` still participates in
  exclusion and availability, and can only be released, not cancelled.
- Booking quantity lines must allocate units equal to their quantity when
  that flow is built; `hold_equipment_selection` and
  `confirm_equipment_selection` already do this atomically for a whole
  selection. Read-only availability results (including whole-cart feasibility
  from `equipment_selection_availability`) are advisory until the booking flow
  writes the units; the exclusion constraint and write RPCs remain the source
  of truth at write time.

## Alternatives considered
- **Separate allocation tables per booking type:** rejected — overlap across
  rentals and service bookings cannot be enforced by one exclusion
  constraint.
- **Application-only availability checks:** rejected — races can double-book.
- **Unallocated quantity holds:** rejected — counting remaining quantity per
  model while also supporting specific units invites double-counting; allocate
  units up front instead.
- **Mutating `equipment_units.status` on holds:** rejected — future holds do
  not change current physical status and would corrupt `equipment.stock`.
