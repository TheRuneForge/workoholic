# Repository automation

What the repository does by itself, and what it needs from the owner. Read this before changing the merge process or a dependency tool.

## Pull request lifecycle and merge policy

### Branches and protections

- `dev` is the integration branch. Feature and maintenance pull requests target `dev`.
- `main` is the release branch. Promotion from `dev` to `main` is owner-controlled; agents do not create or merge that promotion.
- Never push directly to `dev` or `main`. Both branches are protected by active rulesets. Treat the live rulesets as authoritative for required checks and approvals; check the target branch rather than assuming every repository has identical checks.
- The rulesets permit squash only, require linear history, and protect the branch against deletion and non-fast-forward updates. The main ruleset requires CodeQL and any repository-specific build checks configured there. CodeRabbit is handled as a separate review-completion gate, not a required GitHub status check: SKIPPED and Review rate limited can pass without a completed review.
- On `main`, an approval from the designated reviewer team is required for changes to `CODEOWNERS`, `AGENTS.md`, `CLAUDE.md`, `CODEX.md`, `REPO.md` or `SECURITY.md`. `CODEOWNERS` also requires owner review for `.github/workflows/`, `.github/scripts/` and `CODEOWNERS` itself.
- All five repositories allow auto-merge and squash, disable merge commits and rebase merges, and automatically delete merged head branches. Auto-merge must still be explicitly enabled on each individual PR.
- There is no merge queue. Do not add a queue or `merge_group` triggers unless the owner explicitly requests one.

### Standard lifecycle

1. Open a draft PR and keep it draft while work is in progress.
2. Complete local tests, linting, code review and security review. Batch fixes and pushes; do not spend CI runs on iterative debugging.
3. Once the change is final, mark it Ready for review. This triggers CodeRabbit's first review. Do not enable auto-merge yet.
4. Verify a completed CodeRabbit review of the current PR head. SKIPPED, Review rate limited, or a green status without a completed review is insufficient. If rate-limited, check availability with @coderabbitai rate limit, wait for the rolling allowance to replenish, then trigger one review with @coderabbitai review. Avoid repeated review requests and pushes that consume review capacity. Any new commit after review requires a fresh review before merge.
5. Resolve or explicitly assess the review findings. Only after the review is complete and its findings are addressed, enable auto-merge with squash (gh pr merge --auto --squash).
6. GitHub waits for the remaining required status checks and human approvals. Leave auto-merge enabled while waiting for those remaining requirements. Never bypass, weaken or silently remove them. Keep auto-merge disabled while the CodeRabbit review is pending.
7. If a finding arrives before merge, disable auto-merge, return the PR to draft, fix the complete set of findings in a coherent batch, validate locally, then mark it ready and obtain a fresh CodeRabbit review before enabling auto-merge again. Do not push new work to a Ready PR without a new review.
8. After a successful squash merge, GitHub deletes the head branch automatically. If a defect is discovered later, open a new corrective PR; do not rewrite shared branch history or treat main as irreversible.

### CodeRabbit review and rate limits

CodeRabbit is a review-completion gate in the PR process, not a required GitHub status check. A SKIPPED result or the passing Review rate limited check can appear without a completed review. Never use either as evidence that the PR was reviewed.

The included review allowance is per developer identity and refills over a rolling window, not as a full reset at the top of each hour. To inspect availability without starting a review, comment @coderabbitai rate limit. When capacity is available, @coderabbitai review requests one review of the current PR head. If the allowance is exhausted, wait; do not enable auto-merge while waiting.

Recommended hosted GitHub Cloud V3 review controls, when configured in the repository's CodeRabbit settings:

~~~yaml
version: 3
reviews:
  auto_review:
    enabled: true
    drafts: false
    incremental_review: false
    base_branches:
      - dev
  behavior:
    status:
      progress_updates: true
~~~

This starts the automatic review when a draft becomes ready, limits repeated review events from incremental pushes, and retains progress reporting. V3 uses incremental_review (not the V2 key auto_incremental_review). Progress reporting is informational: it does not turn skipped or rate-limited reviews into failing checks. The actual review must still be verified before auto-merge.

### Process diagram

~~~mermaid
flowchart TD
    A[Feature branch] --> B[Draft PR to dev]
    B --> C[Local tests and code/security review]
    C --> D{Findings resolved?}
    D -- No --> C
    D -- Yes --> E[Mark Ready for review]
    E --> F{CodeRabbit review completed?}
    F -- No --> G{Rate limited?}
    G -- Yes --> H[Check rate limit and wait for refill]
    H --> I[Trigger one review when capacity returns]
    I --> F
    G -- No --> J[Investigate missing or skipped review]
    J --> F
    F -- Yes --> K[Address findings and enable auto-merge squash]
    K --> L{Remaining required checks and approvals satisfied?}
    L -- No --> M[Wait; keep protections in force]
    M --> L
    L -- Yes --> N[GitHub squash-merges PR]
    N --> O[GitHub deletes merged branch]
    O --> P{Defect found later?}
    P -- Yes --> Q[Open a new corrective PR]
    P -- No --> R[Continue development]
~~~

## Dependencies

Dependabot (`.github/dependabot.yml`) updates workflow actions, with a 7-day cooldown, the `dependencies` label and the owner as assignee.

## Workflow pins

Workflow action references use readable version tags, while `.github/workflows/actions.lock` pins every direct and transitive action dependency to a verified commit SHA. The lockfile records the resolved commit SHA for each direct and transitive action dependency. Dependabot updates action versions and their corresponding lockfile entries together.

Run `gh actions-lock` from the repository root whenever a workflow adds, changes or removes an action reference. The command regenerates the lockfile; do not edit `actions.lock` by hand. Review lockfile changes because a changed commit SHA changes the action code that runs. Reusable workflows referenced through `jobs.<job_id>.uses` are not covered by the lockfile and must be pinned directly to a full commit SHA.

