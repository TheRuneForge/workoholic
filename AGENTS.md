# AGENTS.md

## How we work

- Commit only when the change is worth committing. Prefer one coherent commit to several small ones.
- Open every pull request as a draft. While it is a draft, run your own checks on it: tests, linters, a code review and a security review.
- When you are satisfied with the code and its purpose, mark the pull request "Ready for review". Then the automated reviews and code scanning run. Follow them until they are done.
- Fix a finding with a code change. Resolve a thread only when the finding is fixed, or shown to be wrong with evidence. A policy decision stays open for the owner.
- Never add commits to a pull request that is ready for review or has auto-merge on. Every push runs CI and the reviews again and disturbs the merge queue. Plan the whole change and check it while the pull request is a draft, and turn on auto-merge only when the content is final. If something was missed, open a new draft pull request.
- If a pull request that is ready for review becomes conflicting, or keeps an open review thread about a finding you cannot fix without a new commit (a policy decision for the owner is not such a thread), close it and open a new draft pull request with the fix. Do not push to the old one.
- A pull request gets at most two review rounds. If it is still wrong after the second, close it and rewrite it from scratch on a new branch.
- Workflows (`.github/workflows/`), the scripts they run and `.github/CODEOWNERS` are changed only by Dependabot or the owner. Ask the owner first.
- Toolchains come from the Ubuntu archive packages pinned in the workflows. Do not use `setup-*` actions or similar for a toolchain.
- Do exactly what is asked. No extra files, tools, languages or rule changes without asking first.
- Nothing personal in code or docs. Generic placeholders only.
- Code, commits, PRs and labels in English. Documentation is written in Swedish at the root (`README.md`), with an English copy in `docs/eng`. Talk to the owner in Swedish, briefly, and report only what was added, changed or removed.

## Where to read more

- `docs/agents/ubuntu-baseline.md` before changing a runner label, a toolchain install, the Dockerfile base image or the Dependabot configuration.
- `docs/agents/repository-automation.md` for labels, assignees, security alert issues and the merge queue.
