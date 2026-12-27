---
name: sprint-closeout
description: "Close out a sprint: post shipped PR/commit links on Jira, move Jira stories to Done, and close mirrored GitHub issues."
disable-model-invocation: true
---

The reverse of `jira-to-github`. At sprint close, reconcile the GitHub working queue back into Jira (the planning/reporting ledger) and close finished issues. See `docs/agents/issue-tracker.md` for tracker conventions.

## Steps

1. **Confirm target repo and Jira access.** Run `gh repo view --json nameWithOwner`; only touch the user's own repo. Get the Jira cloudId via the Atlassian tool `getAccessibleAtlassianResources` for `calumpianojohnpaul.atlassian.net`. If the Atlassian tools are unavailable, stop and say which MCP server is missing.
2. **Pick the sprint.** Use the sprint the user names (e.g. `Sprint 3` / `SCRUM Sprint 3`); if none, default to the most recent sprint and state which one. Read:
   - Jira: `project = SCRUM AND sprint = "SCRUM Sprint N" ORDER BY rank ASC` (include Done tickets; fetch each with `getJiraIssue` view `full` for status and comments).
   - GitHub: `gh issue list --state all --milestone "Sprint N" --json number,title,body,state,closedAt` and extract each issue's Jira key from its `Mirrors Jira [SCRUM-…]` body.
3. **Find what actually shipped.** A ticket only closes out if there is merged work. Find it with:
   - `gh pr list --state merged --limit 200 --json number,title,url,mergedAt,mergeCommit,body,closingIssuesReferences` and match by Jira key (`SCRUM-28`), issue number (`#35`), or title (`Scrum 28`).
   - Fallback: `git log --oneline --all --grep="SCRUM-28\|Scrum 28"`.
   - Treat an issue as shipped only when a merged PR or commit on the default branch references it. Tickets with no merged work, no mirror, or parked/duplicate status are **not** closed — list them separately.
4. **Dry run first.** Build a table of every mirrored issue: Jira key, GitHub issue, merged PR/commit(s), current Jira status, current GitHub state, and the proposed action (`comment + Done + close`, or `skip — no merged work`). Show it and **ask the user to confirm** before mutating anything.
5. **For each confirmed shipped ticket** (idempotent — skip steps already done):
   - **Jira comment:** check `listJiraIssueComments` for an existing comment containing the PR URL or GitHub issue URL. If absent, call `addOrEditJiraIssueComment` with a short markdown note: what shipped, repo PR link, merge commit, and `GitHub: #<n>`.
   - **Jira status:** if the issue is not already in a Done status category, call `listJiraIssueTransitions` and find the transition whose destination status is the Done status (match the status it leads to, not the transition name), then `transitionJiraIssue` with that transition id. Note: comments passed inside `transitionJiraIssue.update` can be silently dropped — always use `addOrEditJiraIssueComment`.
   - **GitHub close:** if the issue is still open, post the PR/commit link with `gh issue comment <n> --body "..."`, then `gh issue close <n> --reason completed`. If it is already closed, skip (commenting with `gh issue close --comment` on an already-closed issue drops the comment).
6. **Report.** Print a final table: Jira key, GitHub issue, PR/commit, Jira status after, GitHub state after, result (`closed out` / `already done` / `skipped — reason`). Leave Jira sprints/epics untouched unless asked.
7. **Optional snapshot.** If the repo keeps sprint snapshots in `docs/status/`, offer to write a short `sprint-N-status.md` from the final table; do not update the old snapshot in place.
