# Repository automation

What the repository does by itself, and what it needs from the owner. Read this before changing the merge process or a dependency tool.

## Merging

- When a pull request is ready, enable auto-merge on it (`gh pr merge --auto --squash`). The queue updates the branch against `main`, runs the checks on the merge group and merges when everything is green.
- A pull request that changes `.github/workflows/`, the scripts they run in `.github/scripts/` or `CODEOWNERS` itself needs a review by the owner named in `CODEOWNERS`, and agents change those files only when the owner has asked for it (see `AGENTS.md`). Nothing else is covered, so other changes need no code-owner review.
- The ruleset `Protect main` allows squash merges only, keeps history linear, forbids force pushes and deletion of `main`, requires every review thread to be resolved and CodeQL to pass, and merges through the merge queue.
- A pull request that is ready for review and becomes conflicting is fixed with a commit that resolves the conflict, and nothing else is added to it.
- The ruleset lives in the repository settings, not in a file. A workflow that gates a merge must also trigger on `merge_group`, or the queue never sees its result.

## Dependencies

Dependabot (`.github/dependabot.yml`) updates workflow actions, with a 7-day cooldown, the `dependencies` label and the owner as assignee.

## Workflow pins

Workflow action references use readable version tags, while `.github/workflows/actions.lock` pins every direct and transitive action dependency to a verified commit SHA. The lockfile records the resolved commit SHA for each direct and transitive action dependency. Dependabot updates action versions and their corresponding lockfile entries together.

Run `gh actions-lock` from the repository root whenever a workflow adds, changes or removes an action reference. The command regenerates the lockfile; do not edit `actions.lock` by hand. Review lockfile changes because a changed commit SHA changes the action code that runs. Reusable workflows referenced through `jobs.<job_id>.uses` are not covered by the lockfile and must be pinned directly to a full commit SHA.

