# Glossary

Domain vocabulary for click_and_rent. These terms are the shared language for issues, specs, tests, and code. Use these words; don't drift to synonyms.

## Identity and access

- **User** — A person with an account, identified by a unique email and a password. Stored in `AUTH_USERS`. Email is always normalized to lowercase.

- **Profile** — A User's public-facing display details, attached 1:1 to a User: `full_name` (required), `phone` (optional), `role`, timestamps. Stored in `PROFILES`, created at the same time as the User.

- **Role** — A User's permission level. Exactly two values: `customer` (the default) and `admin`. Login is identical for both; the role only gates access to the admin workspace.

- **Customer** — A User with the `customer` role. Lands on the marketing site; sees My Profile, My Bookings, and Logout in the account menu.

- **Admin** — A User with the `admin` role. Lands in the separate admin workspace. Admins are assigned manually by an existing admin — there is no self-registration as an admin.

- **Session** — A server-side authenticated login, stored in `sessions`, identified by a token hash and bound to a User. Fixed 7-day expiry; no sliding extension. A User may hold at most 5 concurrent sessions (oldest is evicted when a sixth is created).

- **Sign-out** — Ends all of a User's sessions at once (logout everywhere), not just the current device.

- **Failed login attempt** — An authentication attempt with a correct email but wrong password. Five in a row trigger a **Lockout**.

- **Lockout** — A temporary 15-minute block on a User after 5 failed login attempts. Tracked via `failed_login_attempts` and `locked_until` on `AUTH_USERS`.

- **Password reset** — A single-use, 1-hour token that lets a User set a new password. Stored in `password_resets` (token hash, user FK, expiry, used-at).

## Equipment and reservations

- **Equipment model** — A rentable item type stored in `equipment` (name, category, brand, price per day, specifications, archived). `stock` is its derived count of currently `available` units.
- **Equipment unit** — A physical copy of an Equipment model stored in `equipment_units`, identified by a unique serial number and a lifecycle `status` (`available`, `rented`, `maintenance`, `damaged`, `retired`).
- **Reservation** — A row in `equipment_reservations` claiming one Equipment unit for one Rental booking over a Reservation window (`rental_id` links directly to the owning Rental booking). Status is `held`, `confirmed`, `out`, `released`, `cancelled`, or `expired`.
- **Hold** — A Reservation in `held` status. It blocks availability only while its `hold_expires_at` is in the future; a lapsed hold becomes `expired` and stops blocking.
- **Active reservation** — A `held` (unexpired), `confirmed`, or `out` Reservation. Active reservations for the same Equipment unit may not overlap.
- **Reservation window** — The half-open interval `[reserved_from, reserved_to)` an Equipment unit is reserved for. Adjacent windows do not overlap.
- **Availability** — For an Equipment model and Reservation window, the count of `available` Equipment units with no active overlapping Reservation (and the total registered units). Returned by the `equipment_availability` RPC as aggregate `{ available, total }`; customers never read Reservation rows.
- **Selection availability** — The customer-safe feasibility of a whole cart line set for one Equipment model and reservation windows, returned by `equipment_selection_availability` as per-line available counts plus whether all requested quantities fit distinct units together; advisory until a hold or confirmation writes the units.
- **Whole-selection reservation** — A set of Reservations for one Rental booking created atomically by `hold_equipment_selection` or `confirm_equipment_selection`. Target Equipment rows and the owning booking are locked, distinct units are assigned to every requested quantity slot, and if any line cannot be assigned the whole write rolls back, so competing confirmations cannot both claim the same limited stock.
- **Booking cart** — A Customer's unsent selection of Equipment and inclusive rental dates with quantities, kept in browser storage until booking submission. Prices are estimates and quantities are capped by Availability recorded when each line was added; the whole selection is revalidated on the server against current Reservations and Availability, including overlapping date ranges for the same Equipment. Submitting the cart creates a Rental booking and clears the cart on success.

## Rental bookings

- **Rental booking** — A Customer's order of one or more Equipment models for inclusive Rental windows, identified by a Booking reference. It records a Booking status, Payment status, and price snapshots. Service bookings are a separate, not-yet-built booking kind.
- **Booking reference** — A Rental booking's unique, immutable, human-readable identifier (`CR-XXXX-XXXX`), shown to the Customer and used in the booking detail URL. _Avoid_: booking ID, booking code.
- **Rental item** — One line of a Rental booking: the Equipment model snapshot (name and price per day at booking), quantity, and its own Rental window. Line and booking totals are derived from those snapshots.
- **Rental window** — The inclusive first and last calendar days (Asia/Manila) a Rental item is rented for. Distinct from a Reservation window, which is the half-open timestamp range claimed in the unit ledger.
- **Booking status** — The lifecycle state of a Rental booking. `pending`, `confirmed`, and `ongoing` are Current; `completed`, `cancelled`, and `expired` are Past. Submissions start `pending`; allowed transitions are `pending → confirmed | cancelled | expired`, `confirmed → ongoing | cancelled`, and `ongoing → completed`. Terminal statuses (`completed`, `cancelled`, `expired`) have no outgoing transitions.
- **Booking hold** — The 24-hour window after submission during which a `pending` booking's units stay `held`. The deadline is stored in `rentals.hold_expires_at` and cleared when the booking leaves `pending`. A lapsed pending booking is automatically marked `expired` and its held Reservations become `expired`.
- **Booking status event** — An append-only row in `rental_status_events` recording one creation or allowed transition with `from_status`, `to_status`, actor (`customer`, `admin`, or `system`), optional note, and timestamp. Shown to customers and admins as the booking's status timeline.
- **Submission key** — A client-generated per-attempt UUID stored on `rentals.submission_key` (unique per Customer), so retrying the same cart submission returns the existing booking instead of creating a duplicate. Cart changes start a new attempt key.
- **Current booking** — A Rental booking in `pending`, `confirmed`, or `ongoing` status.
- **Past booking** — A Rental booking in `completed`, `cancelled`, or `expired` status.
- **Payment status** — The booking-level payment state of a Rental booking: `unpaid`, `pending`, `paid`, or `refunded`. Payment transactions are not modelled yet; submission leaves it `unpaid`.

## Service packages

- **Service package** — An admin-managed media service bundle stored in `service_packages`: a case-insensitive unique trimmed name (up to 100 characters), a non-negative total price with at most two decimal places, an `active` flag, and at least one Included service and one Package equipment requirement. Packages are never hard-deleted; deactivating sets `active = false`.
- **Included service** — One package-owned ordered row in `service_package_services`: a required trimmed title (up to 100 characters) and an optional trimmed description (up to 500 characters, blank becomes null). Services are not a separate catalogue.
- **Package equipment requirement** — One ordered row in `service_package_equipment` linking a Service package to an existing Equipment model with a required integer quantity of at least 1; each Equipment model appears at most once per package. The model must be unarchived to create, update, or activate a package. If a referenced model is archived after the package is active, the requirement stays visible to customers and is labeled "Currently unavailable." Requirements share the rental Equipment inventory and are not reservations.
- **Active package** — A Service package with `active = true`. Active packages and their included services/requirements are publicly browsable by signed-out and signed-in visitors through the security-definer public read RPCs (equipment model names and quantities only, never internal equipment columns), readable directly by authenticated customers, and shown in the admin Active packages section.
- **Inactive package** — A Service package with `active = false`. Hidden from customers and all public views, excluded from the public read RPCs, and still editable in the admin Inactive packages section.

## Supporting concepts

- **Admin workspace** — The separate sidebar-based application for admins (dashboard, users, system settings, logs). Distinct from the customer-facing marketing site.
- **Admin-gated route** — A route only reachable by an `admin`: user management, system settings, and system logs.
- **System log** — An audit record of an action (actor, action, entity, old/new data, IP, timestamp) stored in `SYSTEM_LOGS`.

## Error language

- **Auth failure** — Any failed sign-in. Always reported as the generic message "Invalid email or password" — never reveal whether the email exists.
