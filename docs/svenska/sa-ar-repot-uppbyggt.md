# Så är repot uppbyggt

- `apps/web` är Workern (`src`: inloggning, instrumentpanel, körning och automation, lagring, notiser och kvot) med tester bredvid koden.
- `packages/core` och `packages/studentconsulting` är de delade paketen: kärnan och källan för StudentConsulting.
- `wrangler.jsonc` har D1, R2, Workflows, Browser Rendering och en cron-trigger den 10–13 varje månad; `migrations/` innehåller D1-migreringarna.
- `tools/` har `setup.mjs` (skapar saknade resurser och fyller i inställningarna vid Workers Builds), `deploy.sh`, `render.mjs`, `secrets.mjs`, `check-addresses.mjs` och dokumentationsverktygen.
- `test/` innehåller rottesterna för `node --test`. `docker/` och `Dockerfile` kör appen i en container.
