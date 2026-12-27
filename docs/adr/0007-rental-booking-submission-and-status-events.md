# ADR-0007: Rental booking submission, holds, and append-only status events

## Status
Accepted (2026-12-28).

## Context
SCRUM-31 requires customers to create a rental booking from the cart and
monitor it afterward, with a unique reference and traceable allowed statuses.
ADR-0006 introduced the `rentals`/`rental_items` read model but deliberately
left submission, reservation holds, transition rules, and audit history out.
ADR-0005 kept `equipment_reservations` keyed by a logical
`source_type`/`source_id` until a real rental booking existed. Payments,
notifications, and service bookings remain deferred.

## Decision
- **Status vocabulary and graph.** Statuses are `pending`, `confirmed`,
  `ongoing`, `completed`, `cancelled`, and `expired`. Submissions start
  `pending`; allowed transitions are `pending → confirmed | cancelled | expired`,
  `confirmed → ongoing | cancelled`, and `ongoing → completed`. Terminal
  statuses have no outgoing transitions. A `before update of status` trigger
  enforces the graph for every write path.
- **24-hour hold window.** Submission creates held reservations expiring in 24
  hours and stores the same deadline in `rentals.hold_expires_at`. A check
  constraint requires that column only while `pending`; every transition out
  of `pending` clears it. Only hold expiry is automatic; confirmation, pickup,
  cancellation, and completion are explicit actions.
- **Lazy expiry.** `expire_lapsed_rental_bookings()` marks lapsed pending
  bookings and their held reservations `expired`, logs a `system` event, and
  returns a count. Customer pages sweep only the caller's bookings; admin and
  service-role callers sweep all. No cron is introduced. Confirming a lapsed
  pending booking through the transition RPC expires it first and returns an
  `expired` outcome instead of confirming.
- **Reservation-to-rental link.** `equipment_reservations` drops
  `source_type`/`source_id` and gains a required `rental_id` FK
  (`on delete cascade`). Existing rental-source rows are migrated; rows with
  no matching rental are removed. Reservation RPCs are re-keyed on
  `p_rental_id` and granted only to `service_role`.
- **Atomic submission.** `submit_rental_booking(p_lines, p_idempotency_key)` is
  a security-definer RPC that derives the owner from `auth.uid()`, validates
  line shape, strict dates, and non-past dates, rejects unknown/archived
  equipment, snapshots equipment name/price from the database (ignoring any
  client prices), inserts the booking and items, and allocates holds in the
  same transaction; any failure rolls back the whole booking. A client-generated
  UUID in `rentals.submission_key`, unique per customer, makes retries return
  the existing booking instead of creating a duplicate.
- **Atomic transitions and audit trail.** `transition_rental_booking` locks the
  booking, enforces actor rules (customers may only cancel their own
  `pending`/`confirmed` bookings; admins may perform any allowed transition;
  service-role admin calls must present a matching admin profile), syncs the
  reservation ledger (`held → confirmed`, `held/confirmed → cancelled`,
  `held → expired`, `confirmed → out`, `out → released`), updates the booking,
  and returns `{ ok, booking }` or an `expired` outcome. A trigger appends every
  creation and status change to `rental_status_events` with `from_status`,
  `to_status`, actor role (`customer`/`admin`/`system`), optional note (max 500
  characters), and timestamp. `actor_id` has no foreign key so history
  survives account deletion; the append-only guard rejects updates and
  rejects deletes unless the parent rental is already gone.
- **Access.** Customers select only their own rentals, items, and status
  events; admins read all. Direct writes to rentals and events are not granted
  to authenticated callers; booking writes go through the security-definer
  RPCs, and `anon` is revoked from all new functions/tables.
- **Customer and admin surfaces.** Checkout submits the cart once with an
  idempotency key that resets when cart contents change, clears the cart only
  on success, and redirects to `/bookings/[reference]?submitted=1`. Signed-out
  submission redirects to sign-in with a validated internal `next` path and
  preserves the cart. Customer detail shows hold expiry, status timeline, and
  a cancel form for pending/confirmed bookings. Admin `/admin/rental-equipment`
  lists bookings and its detail page exposes only graph-allowed transitions
  with optional notes. Payment status stays read-only and `unpaid` on
  submission.

## Alternatives considered
- **Allow status updates directly from the app/service role:** rejected
  because any path could skip transition validation or audit logging; a
  trigger plus RPCs keeps the rules and trace in the database.
- **Scheduled cron for hold expiry:** rejected for now; lazy sweeps on the
  read/RPC paths cover the acceptance criteria without adding infrastructure.
  The function can be called by a scheduler later.
- **Client-supplied price/name snapshots:** rejected — submission reads current
  equipment names and prices from the database, so stale cart data cannot
  alter booking totals.
- **Cascade-delete event history with the rental:** events do cascade only
  when the parent rental is removed (account deletion), consistent with
  existing permanent deletion; `actor_id` intentionally has no FK so events
  remain truthful if an admin account is later removed.
- **Keep polymorphic reservation source columns:** rejected — rental bookings
  exist now, and a real FK plus cascade makes ownership and cleanup explicit.
  Service bookings can add a nullable `service_booking_id` with a one-of check
  when built.

## Consequences
- Every booking status chronologically traces its creation and allowed
  transitions, with customer/admin/system attribution visible in both
  customer and admin timelines.
- Direct SQL or service-role status updates still cannot violate the graph or
  skip the event log.
- `rental_items` and event logs remain tied to the booking lifecycle; account
  deletion removes the customer's bookings, items, and events.
- Adding service bookings later requires introducing a nullable
  `service_booking_id` on `equipment_reservations` with a one-of constraint,
  and possibly revisiting the adapter RPC signatures.
- Payments and notification hooks can subscribe to `rental_status_events`
  without changing the transition flow.
