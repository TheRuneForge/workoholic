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
3. Once the change is final, mark it Ready for review. This may start automatic CodeRabbit review only where the repository is eligible; public repositories with fewer than 10 stars do not receive automatic reviews. Do not enable auto-merge yet.
4. Verify a completed CodeRabbit review of the current PR head. SKIPPED, Review rate limited, or a green status without a completed review is insufficient. For these public repositories with fewer than 10 stars, activate the Trigger review checkbox in CodeRabbit's status comment; marking Ready or commenting @coderabbitai review is not a substitute for that observed manual trigger. If rate-limited, check availability with @coderabbitai rate limit, wait for the rolling allowance to replenish, then activate Trigger review once. Avoid repeated review requests and pushes that consume review capacity. Any new commit after review requires a fresh review before merge.
5. Resolve or explicitly assess the review findings. Only after the review is complete and its findings are addressed, enable auto-merge with squash (gh pr merge --auto --squash).
6. GitHub waits for the remaining required status checks and human approvals. Leave auto-merge enabled while waiting for those remaining requirements. Never bypass, weaken or silently remove them. Keep auto-merge disabled while the CodeRabbit review is pending.
7. If a finding arrives before merge, disable auto-merge, return the PR to draft, fix the complete set of findings in a coherent batch, validate locally, then mark it ready and obtain a fresh CodeRabbit review before enabling auto-merge again. Do not push new work to a Ready PR without a new review.
8. After a successful squash merge, GitHub deletes the head branch automatically. If a defect is discovered later, open a new corrective PR; do not rewrite shared branch history or treat main as irreversible.

### CodeRabbit review and rate limits

CodeRabbit is a review-completion gate in the PR process, not a required GitHub status check. A SKIPPED result or the passing Review rate limited check can appear without a completed review. Never use either as evidence that the PR was reviewed.

The included review allowance is per developer identity and refills over a rolling window, not as a full reset at the top of each hour. The applied refill rate is adaptive and can be lower than the plan's headline limit; use the PR review receipt or @coderabbitai rate limit to see current availability. For these public repositories with fewer than 10 stars, use the Trigger review checkbox in CodeRabbit's status comment to start a manual review. If the allowance is exhausted, wait; do not enable auto-merge while waiting.

If reviews must stop until included capacity returns, do not enable Pay as you go file reviews. If the After included review limits selector is available, set it to Off. Do not select Automatic or On demand unless the owner explicitly approves paid over-limit reviews.

CodeRabbit Configuration V3

Do not copy a V2 YAML example and merely add `version: 3`. V3 changes the configuration layout and canonical field names; unknown or retired keys are rejected rather than translated. V3 custom pre-merge checks and path instructions are maintained as Markdown files under `.coderabbit/`, while the repository opts in through its primary `.coderabbit.yaml` or `.coderabbit.config.ts`. Migrate each repository using CodeRabbit's current V3 migration guidance and validate the effective configuration before relying on it. Do not introduce a repository configuration file solely to control the review quota: quota continuation is an organization-level billing setting, not a V3 repository YAML option.

These public repositories have fewer than 10 stars, so CodeRabbit disables automatic reviews and publishes a Trigger review checkbox instead. Do not assume that marking a PR Ready starts a review; use that checkbox. If automatic review later becomes available, avoid incremental reviews on every push so a single finished PR does not consume repeated review events. Confirm the effective settings with @coderabbitai configuration.

The included allowance is per developer and refills over a rolling window. Adaptive fair-use limits can lower the available hourly refill rate; the review receipt and `@coderabbitai rate limit` report show the rate and remaining reviews for this account. For exact continuation and billing behavior, see CodeRabbit's [review rate limits](https://docs.coderabbit.ai/management/rate-limits.md) and [usage-based reviews](https://docs.coderabbit.ai/management/usage-based-addon.md) documentation.

Progress reporting is informational: it does not turn skipped or rate-limited reviews into failing checks. The actual review must still be verified before auto-merge.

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
    F -- Yes --> K{Do findings require a new commit?}
    K -- Yes --> X[Return to Draft; fix and validate locally]
    X --> D
    K -- No --> L[Enable auto-merge with squash]
    L --> M{Remaining required checks and approvals satisfied?}
    M -- No --> N[Wait; keep protections in force]
    N --> M
    M -- Yes --> O[GitHub squash-merges PR]
    O --> P[GitHub deletes merged branch]
    P --> Q{Defect found later?}
    Q -- Yes --> R[Open a new corrective PR]
    Q -- No --> S[Continue development]
~~~

## Dependencies

Dependabot (`.github/dependabot.yml`) updates workflow actions, with a 7-day cooldown, the `dependencies` label and the owner as assignee.

## Workflow pins

Workflow action references use readable version tags, while `.github/workflows/actions.lock` pins every direct and transitive action dependency to a verified commit SHA. The lockfile records the resolved commit SHA for each direct and transitive action dependency. Dependabot updates action versions and their corresponding lockfile entries together.

Run `gh actions-lock` from the repository root whenever a workflow adds, changes or removes an action reference. The command regenerates the lockfile; do not edit `actions.lock` by hand. Review lockfile changes because a changed commit SHA changes the action code that runs. Reusable workflows referenced through `jobs.<job_id>.uses` are not covered by the lockfile and must be pinned directly to a full commit SHA.

