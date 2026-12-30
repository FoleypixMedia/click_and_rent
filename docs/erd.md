# Revised ERD — v1.1 working notes and migration plan

Status: working guide (2026-12-28). The revised ERD is a direction, not a
frozen contract; it changes as each slice is built. This version records the
reservation ledger (**SCRUM-25**), the rental booking read model
(**SCRUM-32**), rental booking submission, holds, status transitions, and
the event log (**SCRUM-31**), media service packages (**SCRUM-33**), public
service package browsing (**SCRUM-34**), and what remains deferred. See
[ADR-0005](adr/0005-equipment-reservation-ledger.md) for the reservation-ledger
decision, [ADR-0006](adr/0006-rental-booking-read-model.md) for the booking
schema decision,
[ADR-0007](adr/0007-rental-booking-submission-and-status-events.md) for
submission, transition, and traceability decisions,
[ADR-0008](adr/0008-service-package-composition.md) for service package
composition and write decisions, and
[ADR-0009](adr/0009-public-service-package-read-model.md) for public package
browsing and the public read model.

## What is implemented today

| Table | Role |
| --- | --- |
| `profiles` | Application profile and role per auth user. |
| `equipment_categories` | Category names with soft-delete via `archived`. |
| `equipment` | Equipment model: name, description, category, brand, specifications, price per day, deprecated value, derived `stock`, image, archived. |
| `equipment_units` | One row per physical unit, unique serial number, lifecycle `status`. |
| `equipment_unit_events` | Append-only registration/status-change log for units. |
| `equipment_reservations` | One physical unit claimed by one rental booking (`rental_id` FK) for a half-open window. |
| `rentals` | Customer rental booking: unique reference, status, booking-level payment status, pending hold deadline, submission key, owner. |
| `rental_items` | Immutable per-item snapshot: equipment name, daily rate, quantity, inclusive rental dates. |
| `rental_status_events` | Append-only booking status trace: creation and allowed transitions with actor role, optional note, timestamp. |
| `service_packages` | Admin-managed media service package: unique case-insensitive name, non-negative price, active flag. |
| `service_package_services` | Package-owned ordered service inclusions with required title and optional description. |
| `service_package_equipment` | Ordered Equipment model + quantity requirements sharing the rental Equipment inventory. |

```mermaid
erDiagram
  PROFILES ||--o{ RENTALS : owns
  RENTALS ||--o{ RENTAL_ITEMS : contains
  RENTALS ||--o{ RENTAL_STATUS_EVENTS : "logs status"
  RENTALS ||--o{ EQUIPMENT_RESERVATIONS : "holds units via"
  EQUIPMENT |o--o{ RENTAL_ITEMS : "snapshotted by"
  EQUIPMENT_CATEGORIES ||--o{ EQUIPMENT : classifies
  EQUIPMENT ||--o{ EQUIPMENT_UNITS : "has physical copies"
  EQUIPMENT_UNITS ||--o{ EQUIPMENT_UNIT_EVENTS : "logs lifecycle"
  EQUIPMENT_UNITS ||--o{ EQUIPMENT_RESERVATIONS : "is claimed by"
  SERVICE_PACKAGES ||--o{ SERVICE_PACKAGE_SERVICES : includes
  SERVICE_PACKAGES ||--o{ SERVICE_PACKAGE_EQUIPMENT : requires
  EQUIPMENT ||--o{ SERVICE_PACKAGE_EQUIPMENT : "is required by"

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
    uuid rental_id FK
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
    timestamptz hold_expires_at "pending only"
    uuid submission_key "unique per customer"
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
  RENTAL_STATUS_EVENTS {
    uuid id PK
    uuid rental_id FK
    text from_status "null for creation"
    text to_status
    uuid actor_id "nullable, no FK"
    text actor_role "customer | admin | system"
    text note "nullable, max 500"
    timestamptz created_at
  }
  SERVICE_PACKAGES {
    uuid id PK
    text name "unique case-insensitive, trimmed"
    numeric price "numeric(12,2), >= 0"
    boolean active
    timestamptz created_at
    timestamptz updated_at
  }
  SERVICE_PACKAGE_SERVICES {
    uuid id PK
    uuid package_id FK
    text title
    text description "nullable, max 500"
    integer sort_order
  }
  SERVICE_PACKAGE_EQUIPMENT {
    uuid package_id PK,FK
    uuid equipment_id PK,FK
    integer quantity
    integer sort_order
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
  also clean lapsed holds for the target models or the same booking, so the
  exclusion index frees them. Pending bookings and their held reservations are
  swept to `expired` by `expire_lapsed_rental_bookings()`. Terminal statuses
  (`released`, `cancelled`, `expired`) do not block and require
  `hold_expires_at` to be null.
- **Quantity means specific units.** A hold for quantity N allocates N
  distinct `available` units of the model up front. There are no unallocated
  quantity reservations, so availability is simply a count of physical units.
- **Lifecycle:**

  | Status | Blocks overlap? | `hold_expires_at` | Entered by | Leaves via |
  | --- | --- | --- | --- | --- |
  | `held` | Yes, until expiry | Required | `hold_equipment_units` or `hold_equipment_selection` | confirm, release/cancel, lazy expiry |
  | `confirmed` | Yes | Null | `confirm_equipment_reservations`, `confirm_equipment_selection`, or booking confirm | pickup (`out`), release/cancel |
  | `out` | Yes | Null | Booking `confirmed → ongoing` transition | release (return/close); not cancellable |
  | `released` | No | Null | `release_equipment_reservations` or booking completion | Terminal |
  | `cancelled` | No | Null | `release_equipment_reservations` or booking cancellation | Terminal |
  | `expired` | No | Null | Lazy hold cleanup or booking expiry | Terminal |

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
  on `rental_id` + equipment unit for active statuses). Re-holding after a
  terminal status is allowed.
- **Reservations link to rentals directly.** `equipment_reservations.rental_id`
  is a required FK to `rentals(id)` with `on delete cascade`; the earlier
  logical `source_type`/`source_id` columns were removed in SCRUM-31. Service
  bookings are still deferred and can add a nullable `service_booking_id` plus
  a one-of check when built.

### RPCs and access

| Function | Callable by | Purpose |
| --- | --- | --- |
| `equipment_availability(uuid, timestamptz, timestamptz)` | `authenticated`, `service_role` | Customer-safe aggregate `{ available, total }` for a window. |
| `equipment_selection_availability(uuid, jsonb)` | `authenticated`, `service_role` | Customer-safe per-line `{ available }` counts, `total`, and whole-selection `feasible` flag for cart validation. |
| `hold_equipment_units(uuid, integer, timestamptz, timestamptz, timestamptz, uuid)` | `service_role` | Allocate N units and create held reservations for a rental booking. |
| `hold_equipment_selection(uuid, jsonb, timestamptz)` | `service_role` | Atomically allocate distinct available units for a whole booking selection and create held reservations with one expiry. |
| `confirm_equipment_reservations(uuid)` | `service_role` | Confirm a booking's holds (idempotent; fails if any hold expired or status disallows). |
| `confirm_equipment_selection(uuid, jsonb)` | `service_role` | Atomically allocate distinct available units for a whole selection and create confirmed reservations; competing confirmations cannot claim the same stock. |
| `release_equipment_reservations(uuid, text)` | `service_role` | Mark a booking's active rows `released`, `cancelled`, or `expired`; `out` rows can only be released. |
| `get_public_service_packages()` | `anon`, `authenticated`, `service_role` | Public read model: active packages ordered by name with ordered services and equipment requirements (model name, quantity, archived flag). |
| `get_public_service_package(uuid)` | `anon`, `authenticated`, `service_role` | Public read model for one active package; null for inactive, unknown, or null id. |

The internal `equipment_selection_allocation(uuid, jsonb)` helper and
`reserve_equipment_selection_internal(uuid, jsonb, text, timestamptz)` writer
are not exposed to API roles; the customer-safe availability RPC strips
assigned unit ids before returning per-line counts. Whole-selection writes
lock the owning rental and target Equipment rows in sorted ID order and take
a per-rental transaction advisory lock, so competing confirmations for limited
stock serialize instead of both succeeding.

`equipment_reservations` has RLS enabled. Authenticated admins can select rows;
customers have no row access and only see aggregate availability/feasibility
through the security-definer RPCs. `anon` has no access. There are no direct
insert/update/delete policies; all writes go through the service-role RPCs.

## Rental booking rules (implemented)

- **Booking reference.** `rentals.reference` is unique and immutable, generated
  by the database as a random non-sequential `CR-XXXX-XXXX` code.
- **Booking status.** One of `pending`, `confirmed`, `ongoing`, `completed`,
  `cancelled`, `expired` (default `pending`). `pending`/`confirmed`/`ongoing`
  are Current; the rest are Past. Allowed transitions are
  `pending → confirmed | cancelled | expired`, `confirmed → ongoing | cancelled`,
  and `ongoing → completed`; terminal statuses have no outgoing transitions.
  A trigger enforces the graph for every update path.
- **Booking hold.** Submissions create held reservations for 24 hours and store
  the deadline in `rentals.hold_expires_at`. A check constraint requires it
  exactly while `pending`; every transition clears it. Lapsed pending bookings
  are swept to `expired` (and their held reservations to `expired`) by
  `expire_lapsed_rental_bookings()` on customer/admin reads and lifecycle RPCs.
  Confirming a lapsed pending booking returns an `expired` outcome instead.
- **Submission key.** A client-generated per-attempt UUID is stored in
  `rentals.submission_key`, unique per customer, so retries return the existing
  booking. Cart changes start a new attempt key.
- **Payment status.** Booking-level `payment_status`: `unpaid` (default),
  `pending`, `paid`, `refunded`. Detailed payment transactions are still
  deferred; submission leaves payment status `unpaid` and the admin tracking
  view shows it read-only.
- **Rental items.** Each item snapshots `equipment_name`, `price_per_day`, and
  `quantity`, and carries its own inclusive `start_date`/`end_date`
  (Asia/Manila civil dates). Name, price, quantity, dates, and `rental_id` are
  immutable; the only allowed update clears `equipment_id` when the equipment
  row is hard-deleted. Line and booking totals are derived by the app from the
  snapshots, not stored. Submission snapshots names and prices from the
  database, never from the cart.
- **Status events.** `rental_status_events` is an append-only log written by a
  trigger on booking creation and every status change, recording
  `from_status`, `to_status`, `actor_role` (`customer`/`admin`/`system`),
  optional `actor_id` (no FK), optional note (max 500 characters), and
  timestamp. Updates are always rejected; deletes are only allowed after the
  parent rental has been removed by cascade.
- **Booking RPCs.** `submit_rental_booking(p_lines, p_idempotency_key)` is a
  security-definer RPC callable by `authenticated`/`service_role` that derives
  the owner from `auth.uid()`, validates input, creates the pending booking and
  items, and allocates holds atomically (rolling back on failure).
  `transition_rental_booking(p_rental_id, p_to_status, p_note, p_actor_id,
  p_actor_role)` validates actor rules (customers may only cancel their own
  pending/confirmed bookings; admins may perform any allowed transition; a
  service-role admin call must name a matching admin profile), syncs
  reservations (`held → confirmed`, `held/confirmed → cancelled`,
  `held → expired`, `confirmed → out`, `out → released`), updates status, and
  appends the event. `expire_lapsed_rental_bookings()` sweeps lapsed pending
  bookings; customers sweep only their own, admins/service role sweep all.
- **Access.** RLS lets customers select only their own `rentals`,
  `rental_items`, and `rental_status_events`; admins can select all rows.
  Direct authenticated writes to bookings/events are not granted; writes go
  through the security-definer RPCs (or service role). `anon` has no access.
  Deleting a customer account cascades their bookings, items, events, and
  reservations.

## Service package rules (implemented)

- **Package shape.** `service_packages` stores a trimmed name (1–100 chars,
  unique case-insensitively), a `numeric(12,2)` non-negative price (max
  `9999999999.99`), and an `active` flag defaulting to `true`. A trigger keeps
  `updated_at` current. Packages are never hard-deleted; deactivation hides
  them from customers while preserving their services, equipment links, and
  price for editing.
- **Included services.** `service_package_services` holds package-owned
  ordered rows (`sort_order` unique per package): required trimmed title
  (1–100 chars) and optional trimmed description (max 500 chars; blank
  normalized to null). At least one row is required per package.
- **Equipment requirements.** `service_package_equipment` links a package to
  existing `equipment` models with an integer quantity ≥ 1, unique per package
  and ordered by `sort_order`. At least one requirement is required. Archived
  equipment is rejected on create, update (including saves that keep a package
  inactive), and activation; admin links to archived models stay visible and
  flagged so they can be replaced. Requirements are composition only — they do
  not reserve units or block rentals (booking enforcement is deferred to the
  service-booking slices).
- **Atomic writes.** `validate_service_package_input` is internal
  (`security definer`, no API grant). The `service_role`-only RPCs
  `create_service_package`, `update_service_package`, and
  `set_service_package_active` validate, lock/update the package header, fully
  replace ordered children on update, and enforce equipment archives in one
  transaction. Activation fails when any linked model is archived.
- **Access.** RLS is enabled on all three tables. Authenticated customers may
  select only `active = true` packages and their child rows; admins select all
  rows. `anon` has no direct table access and no direct insert/update/delete
  policies or grants exist — writes go through the service-role RPCs.
  Security-definer read RPCs `get_public_service_packages()` and
  `get_public_service_package(uuid)` expose only the customer-facing
  projection of active packages (including ordered services and equipment
  model name × quantity with an archived flag) to `anon`, `authenticated`,
  and `service_role`; internal equipment columns are never returned.
- **Public browsing.** `/packages` shows an alphabetical card grid of active
  packages and `/packages/[id]` shows one package; both require no sign-in,
  show every Included service, every Package equipment requirement as model
  name × quantity, and the two-decimal total price. Archived equipment linked
  to an active package stays visible and is labeled "Currently unavailable."
  Malformed, unknown, or inactive ids return 404. Package booking is not yet
  available (#50).
- **Admin surface.** `/admin/packages` lists Active and Inactive packages with
  add/edit modals (dynamic service and equipment rows, archived-equipment
  flags) and a confirmed Activate/Deactivate action. The sidebar **Packages**
  item links here; **Package Booking** remains a placeholder.

## Revised ERD target (deferred pieces)

The rest of the revised ERD stays as direction until its own slice is built:

- `service_bookings` + `service_booking_equipment`, including
  `package_price_at_booking` and customer ownership, plus booking submission
  and the shared-equipment availability rules for booked packages. Service
  package composition already exists (above); rental bookings and their item
  snapshot fields exist as above, and the deferred naming in the original ERD
  (`price_per_day_at_rental`) maps to `rental_items.price_per_day`.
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
4. **Phase 3 — bookings + rental flow:** `rentals`/`rental_items`, the
   customer history/detail read views, cart submission, 24-hour holds, lazy
   expiry, status transitions, the append-only event log, and direct
   `equipment_reservations.rental_id` FKs are implemented (SCRUM-32,
   SCRUM-31). Media service package tables and service-role package RPCs are
   implemented in `20261228000001_create_service_packages.sql` (SCRUM-33); the
   public package read RPCs are implemented in
   `20261230000000_public_service_package_read_model.sql` (SCRUM-34).
   Still to come: `service_bookings`/`service_booking_equipment`
   and its one-of reservation link, and any future pickup/return timing rules
   (the lifecycle transitions exist; automatic pickup/return is intentionally
   out of scope).
5. **Phase 4 — supporting modules:** payments, notifications, feedback,
   inventory adjustments, settings, logs — each its own migration/tests after
   the booking core is stable.

Open questions to settle in later phases: payment/down-payment rules, pickup
and return time-of-day policy, whether a booking may partially confirm or
release individual units, and whether expired holds need a scheduled sweep in
addition to lazy cleanup. None of these block SCRUM-25's date-based
availability display.
