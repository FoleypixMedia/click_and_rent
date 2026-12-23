# Sprint 2 — status snapshot (2026-12-15)

> Snapshot written 2026-12-15. Every claim was true then but may have moved on — re-check branches, issues, and Jira before acting. Issue bodies are not duplicated here; follow the links.

## Where things live

- **Jira** (planning/reporting ledger): <https://calumpianojohnpaul.atlassian.net> — project `SCRUM`, board `1`, active sprint **SCRUM Sprint 2** (2026-12-14 → 2026-12-19, goal *Equipment catalog and inventory*), Epic **SCRUM-4** *Equipment Catalog & Inventory Tracking*.
- **GitHub** (working queue for agents): `FoleypixMedia/click_and_rent`. Milestone **Sprint 2** (due 2026-12-19).
- **Convention:** `docs/agents/issue-tracker.md` § *GitHub ↔ Jira mapping*. Jira is updated at standup/sprint close; GitHub is authoritative for `/implement`.

## Sprint 2 issue map

| GitHub | Jira | Title | Blocked by |
|---|---|---|---|
| [#22](https://github.com/FoleypixMedia/click_and_rent/issues/22) | SCRUM-22 | Manage equipment categories and catalog records | — (startable) |
| [#23](https://github.com/FoleypixMedia/click_and_rent/issues/23) | SCRUM-24 | Track each physical equipment unit | #22 |
| [#24](https://github.com/FoleypixMedia/click_and_rent/issues/24) | SCRUM-25 | Display inventory availability for chosen dates | #23 |
| [#25](https://github.com/FoleypixMedia/click_and_rent/issues/25) | SCRUM-26 | Browse and filter rental equipment | — (see parked item) |
| [#26](https://github.com/FoleypixMedia/click_and_rent/issues/26) | SCRUM-27 | Mark equipment as maintenance, damaged, or retired | #23 |

**Frontier:** #22 is ready now. #23 unblocks #24 and #26. #25 is unblocked but parked (below).

## Done

- Closed the Sprint 1 (Scrum 21) GitHub issues #17–#21 after merging `SCRUM-21-consistent-user-feedback` to `main` (`4f19082`); verified `tsc`, `eslint`, and `vitest` (115 passed / 15 skipped).
- Created GitHub issues #22–#26 mirrored from the five active Jira Sprint 2 stories (with Jira backlinks and `ready-for-agent`).
- Created milestone **Sprint 2** and assigned #22–#26.
- Added native `blocked by` edges: #23←#22, #24←#23, #26←#23.
- Recorded the GitHub↔Jira mapping in `docs/agents/issue-tracker.md` (commit `8e4fd90`, pushed to `main`).

## Parked — needs PM clarification

- **#25 (SCRUM-26) vs SCRUM-23.** SCRUM-23 *Browse and filter rental equipment* is `Done` (shipped in `ca2613b`; Jira comment confirms the `/equipment` catalogue with category filter, price slider, availability pills, and cards). SCRUM-26 has near-identical acceptance criteria and is marked **High** priority. **Owner will clarify with the PM whether it is a true duplicate.**
- **If confirmed duplicate:** verify #25's two criteria (search/filter; shows rate/category/overview/specifications/status) against `src/components/equipment/equipment-catalog.tsx`, then close #25 with the verification noted. If it is *not* a duplicate, define what SCRUM-26 adds beyond SCRUM-23 before scheduling.

## Next steps

1. Confirm the #25 / SCRUM-23 decision with the PM.
2. Implement #22 first (`/implement` → `/tdd` → `/code-review`), then the frontier opens.
3. At sprint close: comment the commit/PR link on each Jira ticket, move it to Done, close the matching GitHub issue.

## Suggested skills for the next session

- `/ask-matt` — re-orient if unsure where to enter.
- `/implement` per ticket, driving `/tdd`, closing with `/code-review`.
- `/retro` after the sprint to fold lessons into the environment.
