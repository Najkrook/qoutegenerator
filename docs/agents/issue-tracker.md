# GitHub issue tracker

Use GitHub Issues in `Najkrook/qoutegenerator` for issues and specs. Run `gh` from the checkout so it can resolve the repository from `origin`.

## Issue operations

- Publish an issue or spec with `gh issue create --title "..." --body-file <file>`.
- Fetch a ticket with `gh issue view <number> --json number,title,body,labels,comments,author,createdAt,updatedAt,state`.
- List open tickets with `gh issue list --state open --json number,title,labels,updatedAt`. Add `--label` or change `--state` as needed.
- Comment with `gh issue comment <number> --body-file <file>`.
- Change labels with `gh issue edit <number> --add-label "..."` or `--remove-label "..."`.
- Close a ticket with `gh issue close <number>`.

## Pull requests

**PRs as a request surface: no.**

When enabled, list open external PRs with `gh api --paginate 'repos/Najkrook/qoutegenerator/pulls?state=open'`. Keep records with `author_association` of `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, or `NONE`. Read a PR with `gh pr view <number> --comments` and `gh pr diff <number>`. Use `gh pr comment`, `gh pr edit`, and `gh pr close` for changes. For an ambiguous issue or PR number, try `gh pr view <number>` first and fall back to `gh issue view <number>`.

## Wayfinding operations

- Create a map issue with the `wayfinder:map` label and sections for Notes, Decisions so far, and Fog.
- Link each child with `gh issue create --parent <map-number>` or `gh issue edit <map-number> --add-sub-issue <child-number>`. Apply the corresponding `wayfinder:research`, `wayfinder:prototype`, `wayfinder:grilling`, or `wayfinder:task` label. If sub-issues are unavailable, add the child to a task list in the map and put `Part of #<map-number>` in the child body.
- Record blockers with `gh issue edit <child-number> --add-blocked-by <blocker-number>`. If dependencies are unavailable, use a `Blocked by: #<number>` line in the child body and read the linked issues to check their state.
- Read the map's children with `gh issue view <map-number> --json subIssues`. In map order, pick the first open, unassigned child with no open blockers. Read native blockers with `gh issue view <child-number> --json blockedBy`.
- Claim the child with `gh issue edit <child-number> --add-assignee @me` before starting work.
- Resolve the child by commenting with the answer, closing it, and adding a summary and link to Decisions so far in the map.
