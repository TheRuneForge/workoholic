# How the repository is organised

- `apps/web` is the Worker (`src`: sign-in, dashboard, runs and automation, storage, notifications and quota) with tests next to the code.
- `packages/core` and `packages/studentconsulting` are the shared packages: the core and the StudentConsulting source.
- `wrangler.jsonc` has D1, R2, Workflows, Browser Rendering and a cron trigger on the 10th to the 13th of each month; `migrations/` holds the D1 migrations.
- `tools/` has `setup.mjs` (creates missing resources and fills in the settings under Workers Builds), `deploy.sh`, `render.mjs`, `secrets.mjs`, `check-addresses.mjs` and the documentation tools.
- `test/` holds the root tests for `node --test`. `docker/` and `Dockerfile` run the app in a container.
