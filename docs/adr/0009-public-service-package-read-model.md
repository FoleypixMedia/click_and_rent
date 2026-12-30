# ADR-0009: Public service package browsing and read model

## Status
Accepted (2026-12-30). Amends the access decision in
[ADR-0008](0008-service-package-composition.md).

## Context
SCRUM-34 (#49) requires signed-out and signed-in visitors to browse media
service packages at `/packages` and `/packages/[id]`, seeing every included
service, every package equipment requirement as model name × quantity, and
the total package price. ADR-0008 gave authenticated customers direct SELECT
access to active packages and their children, kept `anon` locked out, and left
customer browsing to #49. Public browsing cannot use that direct table access:
`equipment` holds internal columns such as `deprecated_value` that must not be
exposed, archived equipment referenced by an active package must remain visible
with an "Currently unavailable" label, and package/equipment table grants must
stay closed to `anon`.

## Decision
- **Security-definer public read RPCs.** `20261230000000_public_service_package_read_model.sql`
  adds `get_public_service_packages()` and `get_public_service_package(uuid)`.
  Both are `stable`, `security definer`, `set search_path = ''`, and schema
  qualified. They return only active packages, ordered by
  `lower(name), id`, with ordered `services` (id, title, description) and
  ordered `equipment` (equipment_id, model name, quantity, archived flag).
  The detail function returns `null` for unknown, inactive, or `null` ids.
  Internal equipment columns are never returned. Execute is revoked from
  `public` and granted to `anon`, `authenticated`, and `service_role`.
- **Table access stays closed.** Direct RLS policies and grants on
  `service_packages`, `service_package_services`, `service_package_equipment`,
  and `equipment` are unchanged; `anon` still has no table access and never
  receives equipment columns directly. Authenticated customers keep their
  ADR-0008 direct active-package reads alongside the new RPCs. Admin writes
  remain service-role-only RPCs.
- **Archived equipment stays visible.** Active packages are not filtered by
  the `archived` flag of linked equipment. The RPC returns the archived flag
  and the UI labels those requirements "Currently unavailable" while still
  showing model name and quantity.
- **Public customer surfaces.** `/packages` renders a simple alphabetical card
  grid (no search, filter, or sort controls) and `/packages/[id]` renders one
  package. Both are dynamic request-time reads behind `Suspense` using
  `connection()` and the existing Supabase server client, with loading, empty,
  and load-error states. Malformed, unknown, or inactive ids call `notFound()`.
  Cards and details share one inclusions component and `formatPackagePrice`
  for two-decimal PHP totals. No booking CTA or submission is added; the
  detail page notes package booking is coming soon (#50 owns booking).
- **Generic homepage entry point.** The hardcoded podcast package, ₱50,000
  monthly price, "Most popular" badge, and five-episode commitment copy are
  replaced by a generic package teaser preserving the layout. All package
  links point to `/packages`.

## Alternatives considered
- **Grant `anon` SELECT on package tables and `equipment`:** rejected — it
  exposes equipment columns directly and contradicts keeping package/equipment
  table grants closed to `anon`.
- **Open equipment RLS for public reads:** rejected — customers would receive
  the full `equipment` row shape (including `deprecated_value`) instead of a
  narrow package projection; a public equipment catalogue is out of scope.
- **Read packages with the service-role client from the page:** rejected — the
  service-role key bypasses RLS, widens server-side privilege for a public
  page, and couples the customer surface to admin credentials when a narrow
  security-definer projection can enforce the read boundary in the database.
- **Hide active packages that reference archived equipment:** rejected — the
  package is still active and archived equipment can appear after activation;
  customers should see the requirement and its unavailable status rather than
  the package disappearing.

## Consequences
- Public package browsing works for anonymous and authenticated visitors
  without widening table access or exposing internal equipment fields.
- Service booking (#50) can build on the public projection, while availability
  enforcement for shared equipment remains with #51.
- Future public equipment browsing needs its own explicit projection RPC or
  view rather than reusing package RPCs.
- SQL tests cover the public RPC shape, ordering, active-only filtering,
  archived-equipment flags, and `anon` table denials; Vitest covers public
  payload parsing and price formatting.
