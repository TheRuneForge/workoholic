# REPO.md

Fakta, struktur och lokala kommandon för repositoryt. Agentregler finns i `AGENTS.md`.

## Om repositoryt

Workoholic är en webbapplikation och automatisering för jobbansökningar. Repositoryt är ett npm-workspace med flera appar och paket, byggt kring Cloudflare Workers.

- Språk: TypeScript och JavaScript (Node.js ESM).
- Paket: npm workspaces; `package-lock.json` är incheckad.
- Standardbranch: `main`.
- Cloudflare-konfiguration: `wrangler.jsonc` och miljöexempel.

## Struktur

| Sökväg | Innehåll |
|---|---|
| `apps/` | Applikationer i workspace. |
| `packages/` | Delade workspace-paket. |
| `migrations/` | Databasmigreringar. |
| `tools/` | Deploy-, adress- och setup-verktyg. |
| `docs/`, `site-docs/`, `zensical.toml` | Dokumentation och byggkonfiguration. |
| `requirements-docs.txt` | Låsta dokumentationsberoenden. |
| `main.json` | Repositoryts applikations-/projektkonfiguration. |
| `.github/` | CI, dokumentation, release-please och Actions Lock. |

## Lokala kontroller

Kör från repositoryts rot:

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm test
npm run typecheck
sh tools/deploy.sh cloudflare.example.env --dry-run
node tools/check-addresses.mjs
```

Dokumentationsbygge:

```sh
python3 -m venv .venv-docs
.venv-docs/bin/pip install --require-hashes -r requirements-docs.txt
.venv-docs/bin/zensical build --clean --strict
```

## Konfiguration och beroenden

- `package.json` definierar workspaces och gemensamma kommandon; respektive workspace har egna paketdefinitioner.
- `package-lock.json` styr Node-beroenden. Använd den angivna installationsflaggan för att få samma peer dependency-upplösning som projektet.
- `cloudflare.example.env` och `setup.example.env` är mallar. Lägg aldrig riktiga tokens eller hemligheter i repositoryt.
- `CHANGELOG.md` hanteras av release-please och redigeras inte manuellt.
