# Utveckla

```sh
npm ci --legacy-peer-deps
npm test
npm run typecheck
```

## Kör en lokal kopia

Den här uppsättningen använder en lokal D1-databas och lösenordsinloggning. Du behöver inget Cloudflare-konto, ingen Access-applikation och inga fjärrresurser. Den genererade konfigurationen och de lokala hemligheterna stannar i den Git-ignorerade katalogen `build/`.

Skapa en lokal värdefil och rendera Workern:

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

Skapa lokala inloggnings- och krypteringshemligheter. Lösenordet skrivs ut en gång så att du kan logga in. `.dev.vars` är endast läsbar för din användare och ligger i den ignorerade byggkatalogen.

```sh
node -e 'const { randomBytes } = require("node:crypto"); const { writeFileSync, chmodSync } = require("node:fs"); const password = randomBytes(24).toString("base64url"); const key = randomBytes(32).toString("base64"); writeFileSync("build/.dev.vars", `AUTH_MODE=password\nADMIN_PASSWORD=${password}\nWORKOHOLIC_CONFIG_KEY=${key}\n`, { mode: 0o600 }); chmodSync("build/.dev.vars", 0o600); console.log(`Lokalt administratörslösenord: ${password}`);'
```

Kör migreringarna mot Wranglers lokala D1-databas och starta sedan Workern:

```sh
(cd build && npm exec -- wrangler d1 migrations apply DB --local)
(cd build && npm exec -- wrangler dev)
```

Öppna `http://localhost:8787` och logga in med lösenordet som skrevs ut. Det här kör inte migreringar mot och ansluter inte till någon fjärrdatabas. Följ Cloudflare-instruktionerna för produktion; återanvänd aldrig det lokala lösenordet eller nyckeln.
