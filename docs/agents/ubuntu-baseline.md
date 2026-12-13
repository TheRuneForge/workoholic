# Ubuntu baseline

This page is for coding agents and maintainers. Read it before you change a runner label, a package install in a workflow, the Dockerfile base image or the Dependabot configuration.

## The rule

- Every job on Linux runs on `ubuntu-latest`, which is Ubuntu 26.04 LTS (Resolute Raccoon, released April 2026). Do not write a fixed label such as `ubuntu-26.04`.
- System toolchains come from Ubuntu APT. Zensical is the one documented exception: its exact dependency set is pinned in `requirements-docs.txt` and installed from PyPI into the ignored repository-local `.venv-docs/`. It is used only for documentation and is separate from application dependencies. Do not use `setup-node`, `setup-python`, `dtolnay/rust-toolchain` or similar actions, `pip`, `pipx` or a downloaded binary for them.
- An installed package is pinned to the **major.minor** version Ubuntu 26.04 ships, written as a version glob in the `apt-get install` command: `'nodejs=22.22.*'`. The patch part and the Ubuntu revision float, so a security or bug-fix update from `resolute-updates` or `resolute-security` is taken on the next job or image build. A new major or minor version is not taken until someone changes the pin.
- `--allow-downgrades` is in the command because the runner image can already hold a different version of a pinned package, and the pin has to win. `-o Acquire::Retries=3` makes apt retry a download that fails. `echo /usr/bin >> "$GITHUB_PATH"` makes the installed programs come before the toolchains the runner image ships itself.
- Code and scripts must run on what the pins give: Node.js 22 and npm 9. Zensical 0.1.6 builds the documentation from the repository-local Python environment.

## What the pins are

| Package | Pin | Installed by |
|---|---|---|
| `nodejs` | `22.22.*` | `ci.yml`, `docs.yml`, the Dockerfile |
| `npm` | `9.2.*` | `ci.yml`, the Dockerfile |
| `python3` | `3.14.*` | `docs.yml` |
| `python3-venv` | `3.14.*` | `docs.yml` |

The Ubuntu APT pins cover Python and system toolchains. Zensical 0.1.6 and every resolved Python dependency are pinned in `requirements-docs.txt`; no MkDocs packages are installed from APT.

## What is not installed from APT

- The project's own libraries come from `package-lock.json` through `npm ci`. They are the application's dependencies, not tools.
- GitHub Actions use readable version tags in workflow files and are pinned to verified commit SHAs by `.github/workflows/actions.lock`, including transitive action dependencies. Regenerate the lockfile with `gh actions-lock` whenever an action reference changes; do not edit it by hand. The security scans run as locked actions or a digest-pinned container image (Semgrep as a digest-pinned image, Trivy through its action), because the Ubuntu archive does not carry them. Nothing is installed on the runner for them by hand.
- There is no workflow linter in CI: actionlint is not in the Ubuntu archive, so it is not used.

## Who keeps versions current

- **APT patch updates** move by themselves. A workflow job runs `apt-get update` first, and a container is built with `apt-get upgrade`, so both get the newest patch and revision inside the pinned major.minor. On a long-lived host the same updates arrive through unattended-upgrades. Dependabot has no APT ecosystem and does not touch these packages.
- **Dependabot** (`.github/dependabot.yml`) updates what moves on its own version numbers: workflow actions, the npm lockfile and the Dockerfile base image digest. A new release waits 7 days (cooldown).
- **A new major.minor** of a pinned package arrives with a new Ubuntu release, not with an update. When GitHub moves `ubuntu-latest` to the next LTS, a pin that does not exist there makes `apt-get install` fail. That failure is the signal: look up the new versions, change the pins in every workflow and in the Dockerfile, and change the table above in the same pull request.

## Looking up a version

Use `https://packages.ubuntu.com/resolute/<package>`, `apt-cache policy <package>` on a 26.04 machine, or the archive index `http://archive.ubuntu.com/ubuntu/dists/resolute/<main|universe>/binary-amd64/Packages.gz`. Packages that Ubuntu builds together must be changed together.

## The container image

The Dockerfile starts from `ubuntu:latest` pinned by digest (the same image as `ubuntu:26.04`) and Dependabot's `docker` ecosystem moves the digest. It runs `apt-get update && apt-get upgrade -y` first, so an image build takes the updates and security fixes the archive holds at that moment. `nodejs` and `npm` are pinned to major.minor as above; the libraries Chrome needs follow the archive.
