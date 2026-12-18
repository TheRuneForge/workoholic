# Repository conventions

## Documentation language

- Write and maintain documentation in English and Swedish.
- Keep the Swedish version under `/sv`, mirroring the English documentation structure where practical.
- Keep both language versions aligned when documentation changes; do not leave one language stale.

## Documentation tooling

- Use Zensical to build and serve the repository documentation.
- Keep Zensical and its complete dependency set pinned in `requirements-docs.txt`.
- Install the pinned documentation toolchain into the ignored repository-local `.venv-docs/`; do not install it into the system Python environment or mix it with application dependencies.
- Python and the virtual-environment support must come from the repository's supported Ubuntu environment. Do not introduce a separate Python toolchain manager or an unpinned documentation dependency.
- Keep documentation build configuration and navigation in the repository. Validate both language versions with the same documentation build.

## Package installation policy

- Zensical 0.1.6 is the sole PyPI exception to the APT-only package requirement. Install it and its complete pinned dependency set only in `.venv-docs/`, using `requirements-docs.txt`.
- Python and virtual-environment support must come from Ubuntu APT. Do not generalize the Zensical exception to any other package or tool.
- Do not bypass dependency, license or security-policy findings; report them and wait for an owner decision when an exception is needed.

## Repository-specific guidance

- Keep this file focused on repository facts, conventions, architecture and documentation/tooling requirements. Agent behavior and task execution rules belong in `AGENTS.md`.

## Ubuntu toolchain

Linux jobs use ubuntu-latest (Ubuntu 26.04 LTS). Keep that floating runner label. System toolchains come from Ubuntu APT and are pinned to MAJOR.MINOR.*; patch levels and Ubuntu revisions float to matching archive updates. Dependabot has no APT ecosystem and does not update these packages.

| Package | Pin | Workflow |
|---|---|---|
| nodejs | 22.22.* | ci.yml, docs.yml, Dockerfile |
| npm | 9.2.* | ci.yml, Dockerfile |
| python3, python3.14, python3.14-minimal | 3.14.* | docs.yml |
| libpython3.14-minimal, libpython3.14-stdlib | 3.14.* | docs.yml |
| python3-venv, python3.14-venv | 3.14.* | docs.yml |

The Dockerfile starts from ubuntu:latest pinned by digest (Ubuntu 26.04), runs apt-get update and apt-get upgrade, and pins Node.js and npm to the versions above. Dependabot's Docker ecosystem updates the base-image digest; its Docker Compose, npm and GitHub Actions ecosystems update container, application and workflow dependencies. Zensical is the sole PyPI toolchain exception: its complete dependency set is pinned in requirements-docs.txt and installed into the ignored .venv-docs/. Do not add separate toolchain managers or downloaded binaries.

No Semgrep or Trivy workflow is configured in this repository.
