---
name: jira-to-github
description: "Mirror Jira stories for the active sprint (or a named sprint) into GitHub issues, idempotently."
disable-model-invocation: true
---

Mirror the Jira stories we need to work on into the GitHub issue tracker, following `docs/agents/issue-tracker.md` (Jira is the planning/reporting ledger; GitHub is the working queue).

## Steps

1. **Confirm target repo.** Run `gh repo view --json nameWithOwner`. Only file issues into the user's own repo; ask if it is not `FoleypixMedia/click_and_rent`.
2. **Get Jira access.** Call the Atlassian tool `getAccessibleAtlassianResources` and use the cloudId for `calumpianojohnpaul.atlassian.net`. If the Atlassian tools are unavailable, stop and tell the user which MCP server is missing.
3. **List the stories.** Use `searchJiraIssuesUsingJql`:
   - Active sprint: `project = SCRUM AND sprint in openSprints() AND issuetype = Story AND statusCategory != Done ORDER BY rank ASC`
   - Named sprint: replace `sprint in openSprints()` with `sprint = "SCRUM Sprint N"` (ask if the user's sprint name is ambiguous).
   Fetch each issue with `getJiraIssue` (view `full`) to get description, acceptance criteria, parent epic, priority, assignee, sprint name/endDate, and issue links.
4. **Find what already exists.** Run `gh issue list --state all --limit 500 --json number,title,body,milestone`. Treat a Jira key as already mirrored when an issue body matches `Mirrors Jira \[?SCRUM-\d+`. Never create a duplicate.
5. **Ensure the milestone.** Look for a milestone named `Sprint N` (derived from the Jira sprint name). If missing, create it with the sprint's end date (`gh api repos/<owner>/<repo>/milestones -f title="Sprint N" -f due_on="<endDate ISO>"`). Ensure the `ready-for-agent` label exists.
6. **Create missing issues** in Jira rank order:

   ```bash
   gh issue create --repo <owner>/<repo> \
     --title "Scrum <number>: <summary>" \
     --label ready-for-agent \
     --milestone "Sprint N" \
     --body "$body"
   ```

   Body format (mirrors existing issues):

   ```markdown
   Mirrors Jira [SCRUM-28](https://calumpianojohnpaul.atlassian.net/browse/SCRUM-28) · Sprint N · Epic: <epic summary> ([SCRUM-5](https://calumpianojohnpaul.atlassian.net/browse/SCRUM-5)) · Priority: <priority>

   ## User story
   <Jira description first paragraph>

   ## Acceptance criteria
   - [ ] <criterion>
   ```

   Title rule: Jira summaries sometimes already start with `Scrum 25: ...`; if so, normalise to `Scrum <number>: <text without prefix>` instead of duplicating it.
7. **Dependencies.** Only add native blocked-by edges when Jira expresses them (`is blocked by` issue links): map the blocker's Jira key to its GitHub issue number and use `gh issue edit <child> --add-blocked-by <blocker>` (or the older REST sub-resource fallback in `docs/agents/issue-tracker.md`). If Jira has no links, do **not** invent blockers — report suggested edges and let the user confirm.
8. **Assignees.** Do not guess Jira → GitHub username mappings. Leave GitHub issues unassigned unless a mapping is recorded in `docs/agents/issue-tracker.md`, and report who is assigned in Jira so the user can decide.
9. **Report.** Print a compact table: Jira key, GitHub issue URL, result (`created` / `skipped — #N already mirrors it`), plus any suggested blockers/assignee gaps.
10. **Don't touch Jira.** Jira stays the planning ledger and is only updated at standup/sprint close. If the user asks to close out a sprint, do that as a separate pass: comment the PR/commit link on each Jira ticket, move it to Done, then close the matching GitHub issue.
