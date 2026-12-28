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
| `apps/web/` | Webbapplikationen (`@workoholic/web`). |
| `packages/` | Delade workspace-paket (`core`, `studentconsulting`). |
| `test/` | Node.js-tester för rotens verktyg och konfiguration. |
| `docker/`, `Dockerfile`, `compose.yaml` | Containerbygge och körning. |
| `wrangler.jsonc`, `cloudflare.example.env`, `setup.example.env` | Worker-konfiguration och miljömallar. |
| `migrations/` | Databasmigreringar. |
| `tools/` | Deploy, rendering, CSP-hashar, adresskontroll, setup och hemlighetshantering. |
| `docs/`, `zensical.toml` | Dokumentation och byggkonfiguration. |
| `requirements-docs.txt` | Låsta dokumentationsberoenden. |
| `main.json` | Exporterad GitHub-ruleset ("Protect main"). Inte applikationskonfiguration. |
| `.github/` | CI, CodeQL, dokumentation, CODEOWNERS och Actions Lock. |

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

Workflow-filerna (Zizmor):

```sh
python3 -m venv /tmp/zizmor
/tmp/zizmor/bin/pip install --require-hashes -r .github/requirements-zizmor.txt
/tmp/zizmor/bin/zizmor --min-severity=high .github/
```

### Nya tystningsdirektiv

CI stoppar nya direktiv som tystar skannrar eller lintare i en PR (jobbet `no-suppressions` i `.github/workflows/ci.yml`). Samma kontroll lokalt mot `origin/main` (ingen träff betyder godkänt):

```sh
P=$(sed -n "s/.*grep -Ei '\(.*\)' <<<.*/\1/p" .github/workflows/ci.yml)
git fetch origin
git diff -U0 origin/main...HEAD -- . ':!.github/workflows/ci.yml' | grep -Ei "$P" && echo "Fel: nya tystningsdirektiv" || echo "OK"
```

### Skannrar

I merge queue kör `.github/workflows/ci.yml` även Zizmor (granskar workflow-filerna, stoppar vid allvarliga fynd) och CodeQL. `.github/workflows/codeql-schedule.yml` kör CodeQL på `main` varje natt. Skanning som körs på GitHub är inställningar utanför repositoryt och beskrivs inte här.

## Verktygskedja

CI installerar nodejs 22.22.* och npm 9.2.* från Ubuntu APT. Dokumentationsjobbet installerar nodejs 22.22.* och Python 3.14.* från Ubuntu APT.

## Dokumentation

- Byggs med Zensical. Konfiguration och navigation ligger i `zensical.toml`.
- Hela den låsta beroendeuppsättningen ligger i `requirements-docs.txt` med exakt version och hashar för alla paket och installeras med `--require-hashes` i `.venv-docs/`. Blanda den inte med applikationens beroenden.
- Python och stödet för virtuella miljöer kommer från Ubuntu APT. Zensical och Zizmor (se `.github/requirements-zizmor.txt`) är de enda PyPI-undantagen.
- Dokumentationen publiceras till GitHub Pages från `main`.

## Konfiguration och beroenden

- `package.json` definierar workspaces och gemensamma kommandon; respektive workspace har egna paketdefinitioner.
- `package-lock.json` styr Node-beroenden. Använd den angivna installationsflaggan för att få samma peer dependency-upplösning som projektet.
- `cloudflare.example.env` och `setup.example.env` är mallar. Lägg aldrig riktiga tokens eller hemligheter i repositoryt.

## Versioner och beroenden

- Commit-typer: `feat`, `fix`, `docs`, `test`, `refactor`, `ci` och `chore`. `!` eller en `BREAKING CHANGE:`-fotnot markerar en brytande ändring.
- Renovate (`.github/renovate.json`) håller GitHub Actions, npm, Docker, Docker Compose och pip uppdaterade. Alla uppdateringar, även major, mergas automatiskt efter sju dagars karenstid (Docker-digest utan karenstid).
- `.github/workflows/actions.lock` skapas av `gh actions-lock` och redigeras inte för hand.
