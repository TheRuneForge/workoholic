# Develop

```sh
npm ci --legacy-peer-deps
npm test
npm run typecheck
```

## Run a local copy

This setup uses a local D1 database and password sign-in. It needs no Cloudflare account, Access application or remote resources. The generated configuration and local secrets stay in the ignored `build/` directory.

Create a local-only values file and render the Worker:

```sh
cat > .cloudflare.local.env <<'EOF'
PUBLIC_HOST=localhost
CF_ACCESS_TEAM_DOMAIN=
CF_ACCESS_AUD=
D1_DATABASE_NAME=workoholic-local
D1_DATABASE_ID=00000000-0000-0000-0000-000000000001
SECRETS_STORE_ID=
CONFIG_NAMESPACE=WorkoholicLocal
SITE_FAMILY=Workoholic
THEME_KEY_PREFIX=workoholic-local
THEME_COOKIE_DOMAIN=
EOF
node tools/render.mjs .cloudflare.local.env build
```

Create local-only authentication and encryption secrets. The password is printed once so you can sign in; `.dev.vars` is restricted to your user and is inside the ignored build directory.

```sh
node -e 'const { randomBytes } = require("node:crypto"); const { writeFileSync, chmodSync } = require("node:fs"); const password = randomBytes(24).toString("base64url"); const key = randomBytes(32).toString("base64"); writeFileSync("build/.dev.vars", `AUTH_MODE=password\nADMIN_PASSWORD=${password}\nWORKOHOLIC_CONFIG_KEY=${key}\n`, { mode: 0o600 }); chmodSync("build/.dev.vars", 0o600); console.log(`Local admin password: ${password}`);'
```

Apply the migrations to Wrangler's local D1 database, then start the Worker:

```sh
(cd build && npm exec -- wrangler d1 migrations apply DB --local)
(cd build && npm exec -- wrangler dev)
```

Open `http://localhost:8787` and sign in with the password printed above. This does not apply migrations to or connect to a remote database. For production, use the Cloudflare setup instructions instead; never reuse the local password or key.
