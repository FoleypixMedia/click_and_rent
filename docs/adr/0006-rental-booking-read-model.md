# ADR-0006: Rental booking read model before the submission flow

## Status
Accepted (2026-12-27). Submission, transition, and status-event decisions are
carried forward by [ADR-0007](0007-rental-booking-submission-and-status-events.md).

## Context
SCRUM-32 adds customer booking history and details, but SCRUM-31 (submit and
track a booking) is not implemented yet and the only booking-adjacent data is
the unit-level `equipment_reservations` ledger keyed by a logical
`source_type`/`source_id`. Payments are a separate deferred module, payment
rules are still open, and the cart currently keeps per-line inclusive dates in
browser storage. Blocking SCRUM-32 on SCRUM-31 would leave the customer
history surface unbuildable; introducing the full payments ledger now would
pre-empt undecided payment rules.

## Decision
- Create minimal `rentals` and `rental_items` tables in SCRUM-32; booking
  submission, reservation holds/confirmations, status transition rules, and
  reservation-to-rental foreign keys stay in SCRUM-31.
- Scope the read model to rental bookings only; service bookings remain
  deferred.
- Give each booking a unique, immutable, database-generated random
  `CR-XXXX-XXXX` reference used for display and the detail route.
- Store each item's inclusive Asia/Manila `start_date`/`end_date` separately
  (matching cart lines) and snapshot `equipment_name`, `price_per_day`, and
  `quantity`. Totals are derived from these immutable snapshots by the app
  rather than stored as additional money columns. `equipment_id` is a nullable
  FK with `on delete set null`.
- Store a constrained booking-level `payment_status` (`unpaid`, `pending`,
  `paid`, `refunded`) until the payments module exists; do not create a
  `payments` ledger yet.
- Show current booking status only; the append-only status event log and
  timeline are deferred to SCRUM-31's traceability requirement.
- Enforce own-row customer reads and admin read-all through RLS, keep writes
  service-role only, and cascade bookings/items when the customer account (and
  profile) is deleted.

## Alternatives considered
- **Block SCRUM-32 on SCRUM-31:** rejected because the history read model and
  its access rules can be delivered and verified independently; blocking would
  stall the story with no design benefit.
- **Introduce the full `payments` table and PayMongo metadata now:** rejected
  because payment/down-payment rules are undecided and the acceptance criterion
  only needs a trustworthy booking-level payment status.
- **Store computed totals on `rental_items`/`rentals`:** rejected because
  immutable snapshot inputs keep totals correct with a single source of truth.
- **Migrate `equipment_reservations` to real rental foreign keys now:**
  rejected to keep the reservation ledger and its RPCs untouched until the
  submission flow actually creates holds/confirmations.

## Consequences
- SCRUM-31 builds booking submission and tracking on top of these tables
  instead of designing the booking schema from scratch.
- Account deletion removes that customer's booking history (consistent with
  the existing permanent account deletion behavior); a retention/anonymization
  policy can be revisited when payment records exist.
- `rental_items` snapshots must remain immutable; only the FK housekeeping
  update clearing `equipment_id` after an equipment hard delete is allowed.
