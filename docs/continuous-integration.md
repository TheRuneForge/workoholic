# Continuous integration

| Workflow | Trigger | What it does |
|---|---|---|
| `ci.yml` | Pull requests targeting `dev` or `main`, or manual dispatch | Installs dependencies, runs tests and typechecking, dry-runs deployment and checks addresses. |
| `docs.yml` | Pull requests targeting `main`, pushes to `main`, or manual dispatch | Builds the documentation with Zensical; publishes it to GitHub Pages on non-PR runs on `main`. |

Workflow action versions and their resolved SHAs are recorded in `.github/workflows/actions.lock`. Pull requests require owner approval and use squash merging. This repository does not use a merge queue.

Svenska: se [docs/sv/README.md](https://github.com/TheRuneForge/workoholic/blob/main/docs/sv/README.md).
