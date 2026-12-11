# Repository automation

What the repository does by itself, and what it needs from the owner. Read this before changing the merge process or a dependency tool.

## Pull request lifecycle and merge policy

### Branches and protections

- `dev` is the integration branch. Feature and maintenance pull requests target `dev`.
- `main` is the release branch. Promotion from `dev` to `main` is owner-controlled; agents do not create or merge that promotion.
- Never push directly to `dev` or `main`. Both branches are protected by active rulesets. Treat the live rulesets as authoritative for required checks and approvals; check the target branch rather than assuming every repository has identical checks.
- The rulesets permit squash only, require linear history, and protect the branch against deletion and non-fast-forward updates. The `dev` ruleset requires CodeRabbit. The `main` ruleset requires CodeQL and any repository-specific build checks configured there.
- On `main`, an approval from the designated reviewer team is required for changes to `CODEOWNERS`, `AGENTS.md`, `CLAUDE.md`, `CODEX.md`, `REPO.md` or `SECURITY.md`. `CODEOWNERS` also requires owner review for `.github/workflows/`, `.github/scripts/` and `CODEOWNERS` itself.
- All five repositories allow auto-merge and squash, disable merge commits and rebase merges, and automatically delete merged head branches. Auto-merge must still be explicitly enabled on each individual PR.
- There is no merge queue. Do not add a queue or `merge_group` triggers unless the owner explicitly requests one.

### Standard lifecycle

1. Open a draft PR and keep it draft while work is in progress.
2. Complete local tests, linting, code review and security review. Batch fixes and pushes; do not spend CI runs on iterative debugging.
3. Once the change is final, mark it Ready for review and enable auto-merge with squash (`gh pr merge --auto --squash`). Do this for every PR, including PRs that still need the owner's approval.
4. GitHub waits for all required status checks and human approvals. Leave auto-merge enabled while waiting. Never bypass, weaken or silently remove a required check or review.
5. If a finding arrives before merge, disable auto-merge, return the PR to draft, fix the complete set of findings in a coherent batch, validate locally, then mark it ready and enable auto-merge again. Do not push new work to a Ready PR.
6. After a successful squash merge, GitHub deletes the head branch automatically. If a defect is discovered later, open a new corrective PR; do not rewrite shared branch history or treat `main` as irreversible.

### Process diagram

```mermaid
flowchart TD
    A[Feature branch] --> B[Draft PR to dev]
    B --> C[Local tests and code/security review]
    C --> D{Findings resolved?}
    D -- No --> C
    D -- Yes --> E[Ready for review + enable auto-merge squash]
    E --> F{Required checks and approvals satisfied?}
    F -- No --> G[Wait; keep protections in force]
    G --> F
    F -- Yes --> H[GitHub squash-merges PR]
    H --> I[GitHub deletes merged branch]
    I --> J{Defect found later?}
    J -- Yes --> K[Open a new corrective PR]
    J -- No --> L[Continue development]
```

## Dependencies

Dependabot (`.github/dependabot.yml`) updates workflow actions, with a 7-day cooldown, the `dependencies` label and the owner as assignee.

## Workflow pins

Workflow action references use readable version tags, while `.github/workflows/actions.lock` pins every direct and transitive action dependency to a verified commit SHA. The lockfile records the resolved commit SHA for each direct and transitive action dependency. Dependabot updates action versions and their corresponding lockfile entries together.

Run `gh actions-lock` from the repository root whenever a workflow adds, changes or removes an action reference. The command regenerates the lockfile; do not edit `actions.lock` by hand. Review lockfile changes because a changed commit SHA changes the action code that runs. Reusable workflows referenced through `jobs.<job_id>.uses` are not covered by the lockfile and must be pinned directly to a full commit SHA.

