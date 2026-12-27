# Revised ERD — v1.1 working notes and migration plan

Status: working guide (2026-12-27). The revised ERD is a direction, not a
frozen contract; it changes as each slice is built. This version records the
reservation ledger (**SCRUM-25**) and the rental booking read model
(**SCRUM-32**), and what remains deferred. See
[ADR-0005](adr/0005-equipment-reservation-ledger.md) for the reservation-ledger
decision and [ADR-0006](adr/0006-rental-booking-read-model.md) for the booking
schema decision.

## What is implemented today

| Table | Role |
| --- | --- |
| `profiles` | Application profile and role per auth user. |
| `equipment_categories` | Category names with soft-delete via `archived`. |
| `equipment` | Equipment model: name, description, category, brand, specifications, price per day, deprecated value, derived `stock`, image, archived. |
| `equipment_units` | One row per physical unit, unique serial number, lifecycle `status`. |
| `equipment_unit_events` | Append-only registration/status-change log for units. |
| `equipment_reservations` | One physical unit claimed for one booking for a half-open window. |
| `rentals` | Customer rental booking: unique reference, status, booking-level payment status, owner. |
| `rental_items` | Immutable per-item snapshot: equipment name, daily rate, quantity, inclusive rental dates. |

```mermaid
erDiagram
  PROFILES ||--o{ RENTALS : owns
  RENTALS ||--o{ RENTAL_ITEMS : contains
  EQUIPMENT |o--o{ RENTAL_ITEMS : "snapshotted by"
  EQUIPMENT_CATEGORIES ||--o{ EQUIPMENT : classifies
  EQUIPMENT ||--o{ EQUIPMENT_UNITS : "has physical copies"
  EQUIPMENT_UNITS ||--o{ EQUIPMENT_UNIT_EVENTS : "logs lifecycle"
  EQUIPMENT_UNITS ||--o{ EQUIPMENT_RESERVATIONS : "is claimed by"

  EQUIPMENT_CATEGORIES {
    uuid id PK
    text name UK
    boolean archived
  }
  EQUIPMENT {
    uuid id PK
    uuid category_id FK
    text name
    text brand
    jsonb specifications
    numeric price_per_day
    integer stock "derived available-unit count"
    boolean archived
  }
  EQUIPMENT_UNITS {
    uuid id PK
    uuid equipment_id FK
    text serial_number UK
    text status
  }
  EQUIPMENT_RESERVATIONS {
    uuid id PK
    uuid equipment_unit_id FK
    text source_type "rental | service_booking (logical for now)"
    uuid source_id
    timestamptz reserved_from
    timestamptz reserved_to
    text status
    timestamptz hold_expires_at
  }
  RENTALS {
    uuid id PK
    text reference UK
    uuid customer_id FK
    text status
    text payment_status
    timestamptz created_at
  }
  RENTAL_ITEMS {
    uuid id PK
    uuid rental_id FK
    uuid equipment_id "nullable, ON DELETE SET NULL"
    text equipment_name "snapshot"
    numeric price_per_day "snapshot"
    integer quantity
    date start_date "inclusive"
    date end_date "inclusive"
  }
```

## Reservation rules (implemented)

- **One row = one unit + one window.** `reserved_from`/`reserved_to` are
  absolute timestamps and the window is half-open `[reserved_from,
  reserved_to)`. Adjacent windows on the same unit do not overlap.
- **Active statuses block overlap:** `held`, `confirmed`, `out`. A GiST
  exclusion constraint (`btree_gist`) prevents overlapping active rows on the
  same unit, including races between concurrent writers.
- **Hold expiry is lazy.** A `held` row requires `hold_expires_at`; once that
  passes, availability ignores it. `hold_equipment_units` marks lapsed holds
  for the target model `expired` before allocating, and whole-selection writes
  also clean lapsed holds for the target models or same source, so the
  exclusion index frees them. Terminal statuses (`released`, `cancelled`,
  `expired`) do not block and require `hold_expires_at` to be null.
- **Quantity means specific units.** A hold for quantity N allocates N
  distinct `available` units of the model up front. There are no unallocated
  quantity reservations, so availability is simply a count of physical units.
- **Lifecycle:**

  | Status | Blocks overlap? | `hold_expires_at` | Entered by | Leaves via |
  | --- | --- | --- | --- | --- |
  | `held` | Yes, until expiry | Required | `hold_equipment_units` or `hold_equipment_selection` | confirm, release/cancel, lazy expiry |
  | `confirmed` | Yes | Null | `confirm_equipment_reservations` or `confirm_equipment_selection` | pickup flow (`out`), release/cancel |
  | `out` | Yes | Null | Future pickup flow | release (return/close); not cancellable |
  | `released` | No | Null | `release_equipment_reservations` | Terminal |
  | `cancelled` | No | Null | `release_equipment_reservations` | Terminal |
  | `expired` | No | Null | Lazy hold cleanup | Terminal |

- **Reservations are separate from unit status.** Holds/confirmations do not
  change `equipment_units.status` or `equipment.stock`; those describe current
  physical condition/count. Date-specific availability comes from
  `equipment_availability(p_equipment_id, p_reserved_from, p_reserved_to)`,
  which returns `{ available, total }` (a `total` of all registered units,
  matching `equipment_unit_counts`). A whole cart selection for one model is
  checked with `equipment_selection_availability(p_equipment_id, p_lines)`,
  which returns per-line available counts plus `feasible` — whether every
  requested quantity slot can be assigned a distinct available unit across all
  lines' windows. `hold_equipment_selection` and `confirm_equipment_selection`
  make that check binding for a whole selection; a booking still needs to hold
  or confirm those units before its reservation is active.
- **A booking cannot hold the same active unit twice** (partial unique index
  on source + unit for active statuses). Re-holding after a terminal status is
  allowed.
- **Source is a logical reference for now.** `source_type` is `rental` or
  `service_booking` and `source_id` is a UUID, but the parent booking tables
  do not exist yet. The lifecycle RPCs key on `(source_type, source_id)`.
  Phase 2 replaces these two columns with real nullable `rental_id` /
  `service_booking_id` foreign keys plus a one-of check.

### RPCs and access

| Function | Callable by | Purpose |
| --- | --- | --- |
| `equipment_availability(uuid, timestamptz, timestamptz)` | `authenticated`, `service_role` | Customer-safe aggregate `{ available, total }` for a window. |
| `equipment_selection_availability(uuid, jsonb)` | `authenticated`, `service_role` | Customer-safe per-line `{ available }` counts, `total`, and whole-selection `feasible` flag for cart validation. |
| `hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, text, uuid)` | `service_role` | Allocate N units and create held reservations. |
| `hold_equipment_selection(text, uuid, jsonb, timestamptz)` | `service_role` | Atomically allocate distinct available units for a whole booking selection and create held reservations with one expiry. |
| `confirm_equipment_reservations(text, uuid)` | `service_role` | Confirm a booking's holds (idempotent; fails if any hold expired or status disallows). |
| `confirm_equipment_selection(text, uuid, jsonb)` | `service_role` | Atomically allocate distinct available units for a whole selection and create confirmed reservations; competing confirmations cannot claim the same stock. |
| `release_equipment_reservations(text, uuid, text)` | `service_role` | Mark a booking's active rows `released` or `cancelled`; `out` rows can only be released. |

The internal `equipment_selection_allocation(uuid, jsonb)` helper and
`reserve_equipment_selection_internal(...)` writer are not exposed to API
roles; the customer-safe availability RPC strips assigned unit ids before
returning per-line counts. Whole-selection writes lock target Equipment rows
in sorted ID order and take a per-source transaction advisory lock, so
competing confirmations for limited stock serialize instead of both
succeeding.

`equipment_reservations` has RLS enabled. Authenticated admins can select rows;
customers have no row access and only see aggregate availability/feasibility
through the security-definer RPCs. `anon` has no access. There are no direct
insert/update/delete policies; all writes go through the service-role RPCs.

## Rental booking rules (implemented)

- **Booking reference.** `rentals.reference` is unique and immutable, generated
  by the database as a random non-sequential `CR-XXXX-XXXX` code.
- **Booking status.** One of `pending`, `confirmed`, `ongoing`, `completed`,
  `cancelled`, `expired` (default `pending`). `pending`/`confirmed`/`ongoing`
  are Current; the rest are Past. Status transitions and their audit trail
  arrive with Scrum 31.
- **Payment status.** Booking-level `payment_status`: `unpaid` (default),
  `pending`, `paid`, `refunded`. Detailed payment transactions are still
  deferred.
- **Rental items.** Each item snapshots `equipment_name`, `price_per_day`, and
  `quantity`, and carries its own inclusive `start_date`/`end_date`
  (Asia/Manila civil dates). Name, price, quantity, dates, and `rental_id` are
  immutable; the only allowed update clears `equipment_id` when the equipment
  row is hard-deleted. Line and booking totals are derived by the app from the
  snapshots, not stored.
- **Access.** RLS lets customers select only their own `rentals` and
  `rental_items`; admins can select all rows read-only. There are no
  authenticated write policies; writes are service-role only. Deleting a
  customer account cascades their bookings and items.
- **Reservation ledger untouched.** `equipment_reservations` still keys on
  logical `source_type`/`source_id`; moving it to real rental foreign keys
  belongs to Scrum 31's submission flow.

## Revised ERD target (deferred pieces)

The rest of the revised ERD stays as direction until its own slice is built:

- `service_bookings` + `service_booking_equipment`, including
  `package_price_at_booking` and customer ownership. Rental bookings and their
  item snapshot fields already exist (above); the deferred naming in the
  original ERD (`price_per_day_at_rental`) maps to `rental_items.price_per_day`.
- `payments` (PayMongo metadata), `email_notifications`, and
  `customer_feedback` — each tied to exactly one of a rental or service
  booking, with partial unique indexes for feedback per booking.
- `inventory_adjustments` and `system_logs` / `system_settings`. Define
  whether adjustments create/retire physical units; with serialized units an
  integer quantity change has no direct meaning otherwise.
- `unit_condition` stays separate from `unit_status`; derive “currently
  rented” from `out` reservations (or an equivalent active hold) rather than
  duplicating it in `unit_status`.
- Archival stays soft-delete (`archived`) on equipment/categories; booking and
  payment history must survive.

Schema tightening to apply while building those tables:

- Money columns use `numeric(12,2)` (or integer centavos) with `>= 0` checks.
- Status/condition/method/type columns get `CHECK` constraints.
- One-of checks on polymorphic booking references; partial unique indexes
  where nullable columns are involved.
- `system_settings` singleton check if it stays a single-row table.
- Indexes planned around booking lookup and date-range availability; keep
  customer availability aggregate-only.

## Migration plan

1. **Phase 0 — foundation already applied** (`20261211120000` through
   `20261220000000`: profiles, equipment, units/events, brand/specifications).
2. **Phase 1 — reservation foundation (this change):**
   `20261220010000_create_equipment_reservations.sql` installs `btree_gist`,
   creates `equipment_reservations` with constraints/indexes, adds the four
   RPCs and RLS/grants. SQL suite
   `supabase/tests/equipment_reservations.test.sql` covers overlap rejection,
   adjacency, lazy expiry, confirmation/release/cancel, duplicates, and
   role/RLS behavior.
3. **Phase 2 — SCRUM-25 `/implement`:** wire the detail page Start/End date
   inputs to `equipment_availability` and display date-specific availability.
   No schema change expected. Decide the day-boundary mapping from UI dates to
   Asia/Manila `timestamptz` ranges as part of that UI work.
4. **Phase 3 — bookings + rental flow:** `rentals`/`rental_items` and the
   customer history/detail read views are implemented (SCRUM-32). Still to
   come: booking submission server actions that call the whole-selection
   hold/confirm/release RPCs, moving reservation source to real FKs, pickup/
   return flow (`confirmed` → `out` → `released`), and
   `service_bookings`/`service_booking_equipment`. Whole-selection RPCs
   already allocate one distinct unit per requested quantity slot atomically.
5. **Phase 4 — supporting modules:** payments, notifications, feedback,
   inventory adjustments, settings, logs — each its own migration/tests after
   the booking core is stable.

Open questions to settle in later phases: payment/down-payment rules, pickup
and return time-of-day policy, whether a booking may partially confirm or
release individual units, and whether expired holds need a scheduled sweep in
addition to lazy cleanup. None of these block SCRUM-25's date-based
availability display.
