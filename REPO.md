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

### Nya tystningsdirektiv

CI stoppar nya direktiv som tystar skannrar eller lintare i en PR (`.github/workflows/no-suppressions.yml`). Samma kontroll lokalt mot `origin/main` (ingen träff betyder godkänt):

```sh
P=$(sed -n "s/.*grep -Ei '\(.*\)' <<<.*/\1/p" .github/workflows/no-suppressions.yml)
git fetch origin
git diff -U0 origin/main...HEAD -- . ':!.github/workflows/no-suppressions.yml' | grep -Ei "$P" && echo "Fel: nya tystningsdirektiv" || echo "OK"
```

### Skannrar

Repositoryts filer definierar inga säkerhets-, beroende- eller hemlighetsskannrar utöver kontrollerna ovan. Skanning som körs på GitHub är inställningar utanför repositoryt och beskrivs inte här.

## Verktygskedja

CI installerar nodejs 22.22.* och npm 9.2.* från Ubuntu APT. Dokumentationsjobbet installerar nodejs 22.22.* och Python 3.14.* från Ubuntu APT.

## Dokumentation

- Byggs med Zensical. Konfiguration och navigation ligger i `zensical.toml`.
- Hela den låsta beroendeuppsättningen ligger i `requirements-docs.txt` med exakt version och hashar för alla paket och installeras med `--require-hashes` i `.venv-docs/`. Blanda den inte med applikationens beroenden.
- Python och stödet för virtuella miljöer kommer från Ubuntu APT. Zensical är det enda PyPI-undantaget.
- Dokumentationen publiceras till GitHub Pages från `main`.

## Konfiguration och beroenden

- `package.json` definierar workspaces och gemensamma kommandon; respektive workspace har egna paketdefinitioner.
- `package-lock.json` styr Node-beroenden. Använd den angivna installationsflaggan för att få samma peer dependency-upplösning som projektet.
- `cloudflare.example.env` och `setup.example.env` är mallar. Lägg aldrig riktiga tokens eller hemligheter i repositoryt.

## Versioner, releaser och beroenden

- release-please (`release-type: node`, paket `@jobb/jobb`) uppdaterar `package.json`, manifestet och `CHANGELOG.md`. Redigera inte `CHANGELOG.md` för hand.
- `feat:` ger minor, `fix:` ger patch och `!` eller en `BREAKING CHANGE:`-fotnot ger major. Andra typer är `docs`, `test`, `refactor`, `ci` och `chore`.
- Renovate (`.github/renovate.json`) håller GitHub Actions, npm, Docker, Docker Compose och pip uppdaterade. Renovate mergar minor, patch och digest automatiskt, major mergas för hand. Ändringar i `*.yml`, `*.yaml` och `*.md` kräver teamets godkännande. Säkerhetsuppdateringar öppnas av både Renovate och Dependabot security updates.
- `.github/workflows/actions.lock` skapas av `gh actions-lock` och redigeras inte för hand.

## Fynd till issues

`.github/workflows/fynd-till-issues.yml` skapar och uppdaterar dagligen issues av fynd från code scanning, Dependabot och code quality. Issuen har alla detaljer om fyndet, även kodutdrag och rådata, så att det kan åtgärdas utan behörighet till säkerhetsfliken. Repot är publikt, så issuen är det också.
