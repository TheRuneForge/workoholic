# Continuous integration

| Workflow | Runs on | What it does |
|---|---|---|
| `ci.yml` | the merge queue | installs dependencies, runs the tests and the typecheck, dry-runs the deployment and checks addresses |
| `docs.yml` | pull requests, `main` | builds the documentation and publishes it to GitHub Pages from `main` |
| `security.yml` | the merge queue, weekly | Semgrep and Trivy (filesystem scan) with SARIF upload to code scanning; pull requests from forks upload no SARIF and get a text summary in the job log instead |

Actions are pinned by commit SHA. Merging goes through GitHub's native merge queue.

Svenska: se [docs/sv/README.md](https://github.com/TheRuneForge/workoholic/blob/main/docs/sv/README.md).
