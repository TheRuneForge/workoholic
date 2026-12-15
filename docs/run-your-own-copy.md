# Run your own copy

There are three ways, and they all end in the same app. Pick one.

| Way | You need | Runs on |
|---|---|---|
| [Docker](run-your-own-copy.md#docker) | Docker | Your own machine or server |
| [From your computer](run-your-own-copy.md#from-your-computer) | Node.js 22.12 or newer, a Cloudflare account | Cloudflare |
| [Cloudflare Workers Builds](run-your-own-copy.md#cloudflare-workers-builds) | A GitHub or GitLab account, a Cloudflare account | Cloudflare, on every push to `main` |

A GitHub account is needed for Workers Builds. For Docker and local Wrangler, download the source as a ZIP file or clone it.

### Docker

```sh
ADMIN_PASSWORD='at-least-16-characters' docker compose up -d
```

Choose a password of your own in place of the example. Open <http://localhost:8787>, sign in with the password and fill in the settings. All data, including a generated encryption key, is kept in the `data` volume, so back that volume up. The job site is visited with a Chrome that the container downloads the first time it is needed; `compose.yaml` adds the `SYS_ADMIN` capability so that Chrome can run in its own sandbox. Set `PUBLIC_URL` if the app is reached on another address. Instead of typing the values on the command line you can put them in a file named `.env` next to `compose.yaml`; git ignores it.

The port is published on this machine only. To reach the app from other machines, put a reverse proxy with HTTPS in front of it; `BIND_ADDRESS=0.0.0.0` publishes the port on every network interface without encryption, so use that on a trusted network only. Use Docker Engine 28.3.3 or later; older versions let other hosts on the same network reach ports published on 127.0.0.1.

### Your values on Cloudflare

The values in `cloudflare.example.env` are used for local Wrangler deployments. Workers Builds automatically discovers resource values from Cloudflare during the deploy phase.

| Name | Value |
|---|---|
| `PUBLIC_HOST` | The host name the app is served on, for example `app.example.com`. The domain must be in your Cloudflare account. For an existing installation, changing it also requires a Cloudflare Access application for the new host and its AUD tag in `CF_ACCESS_AUD`; setup reuses the saved audience and does not provision a replacement automatically. |
| `CF_ACCESS_TEAM_DOMAIN` | Your Cloudflare Access team domain, `your-team.cloudflareaccess.com`. |
| `CF_ACCESS_AUD` | The Application Audience (AUD) tag of the Access application in front of the app. When the custom domain, the production `workers.dev` address and the Previews sit behind different Access applications, list every tag, separated by commas without spaces (at most ten). Without it nobody can sign in, so `tools/deploy.sh` refuses to deploy while it is empty. |
| `D1_DATABASE_NAME`, `D1_DATABASE_ID` | Name and ID of your D1 database. |
| `SECRETS_STORE_ID` | ID of your Secrets Store, which holds the key that encrypts the stored settings. |
| `CONFIG_NAMESPACE` | A name mixed into the encryption key derivation. Choose it before the first deploy and keep it unchanged for the lifetime of that installation. Changing it later makes existing encrypted D1 settings unreadable. |
| `THEME_KEY_PREFIX` | Name used for the theme setting in the browser, for example `workoholic`. |
| `THEME_COOKIE_DOMAIN` | Optional. A parent domain to share the theme setting with your other sites. |
| `SITE_FAMILY` | Name shown for the default theme. |

The commands below need Node.js. Install the project dependencies once with `npm ci --legacy-peer-deps`; this also installs Wrangler. Each step can also be done in the Cloudflare dashboard.

Enable R2 once in the Cloudflare dashboard before creating the bucket; the API cannot enable R2 for an account. Do this before the first deploy. The first and the third command print the IDs for the table above; an account has one Secrets Store, so if you already have one, use its ID from `npm exec -- wrangler secrets-store store list --remote` instead of creating it:

```sh
npm exec -- wrangler d1 create workoholic
```

```sh
npm exec -- wrangler r2 bucket create workoholic-evidence
```

```sh
npm exec -- wrangler secrets-store store create workoholic --remote
```

Create the encryption key in the store. The command asks for the value; use the output of `openssl rand -base64 32`, keep a copy and never change it:

```sh
npm exec -- wrangler secrets-store secret create YOUR_STORE_ID --name WORKOHOLIC_CONFIG_KEY --scopes workers --remote
```

Also add a self-hosted Access application for `PUBLIC_HOST` under Zero Trust → Access → Applications and copy its AUD tag, turn on Email Routing for the domain (the Worker has a `send_email` binding), and create an API token for deploying from the "Edit Cloudflare Workers" template with the permissions Account: D1: Edit and Account: Secrets Store: Edit added. The token is the value of `CLOUDFLARE_API_TOKEN` below.

After the first deploy, open the app and fill in the settings. The tables are created and updated by the files in `migrations/` on every deploy.

### From your computer

```sh
cp cloudflare.example.env .cloudflare.env
```

Fill in `.cloudflare.env` (git ignores every `*.env` file except the example), sign in once and deploy:

```sh
npm exec -- wrangler login
```

```sh
sh tools/deploy.sh .cloudflare.env
```

Run the last command again whenever you want to deploy a newer version. `tools/deploy.sh` fills the values into a temporary copy, applies new database migrations, deploys the copy and removes it. Extra arguments go to `wrangler deploy`; `sh tools/deploy.sh .cloudflare.env --dry-run` builds without touching the database or uploading. If `.cloudflare.env` also has the lines `CLOUDFLARE_API_TOKEN=...` and `CLOUDFLARE_ACCOUNT_ID=...`, they are used and `wrangler login` is not needed; if either of the two is already exported in your shell, that value wins over the file.

### Cloudflare Workers Builds

Before creating the Worker, enable R2 once in the Cloudflare dashboard; the API cannot enable R2 for the account. Then create a Worker named `workoholic` from your repository (Workers & Pages → Create → Import a repository). Under Settings → Builds, use:

```sh
Build command: npm ci --legacy-peer-deps
Deploy command: node tools/setup.mjs --workers-build && npm exec -- wrangler deploy
```

Workers Builds has two separate phases. The Build command only installs the locked dependencies: `npm ci --legacy-peer-deps`. The Deploy command then runs `node tools/setup.mjs --workers-build && npm exec -- wrangler deploy`. In that phase, the script uses the Worker's selected Build token to discover resource IDs and other settings, creates any missing resources, stores non-secret settings in KV, and fills in `wrangler.jsonc`. D1 migrations are then applied and Wrangler deploys the completed configuration. No manually entered Workers Build variables or GitHub secrets are needed.

If no custom `PUBLIC_HOST` is configured, setup uses the account's workers.dev address. Sign-in goes through Cloudflare Access, and the deploy step creates the Access application for that address itself: it reads the team domain, finds or creates the application and stores its AUD tag with the other saved settings. The policy lets in the account's members, or the address in the `ADMIN_EMAIL` build variable if you set it. An application that already exists for the address is left as it is. An installation saved earlier with `AUTH=password` keeps password login.

No variable values are needed for the default setup. Saved settings are read from KV on every build and are not overwritten by defaults. To customize an installation, set `PUBLIC_HOST`, `D1_DATABASE_NAME`, `SITE_FAMILY`, `THEME_KEY_PREFIX` or `THEME_COOKIE_DOMAIN` as Workers Build variables. These values override saved settings. `CONFIG_NAMESPACE` may be supplied only before the first deploy; do not add it as a Build variable or change it after the installation has stored encrypted settings. `D1_DATABASE_ID` and `SECRETS_STORE_ID` are discovered automatically and should not be entered manually.

The Build token must have access to the resources managed by this configuration. Cloudflare's automatically generated token normally includes Workers Scripts, KV, R2 and Routes, but not D1 or Secrets Store. Add **D1: Edit**, **Secrets Store: Edit**, **Access: Apps and Policies: Edit** and **Access: Organizations, Identity Providers, and Groups: Read** to the token selected under Settings → Builds → API token. Without the Access permissions the build still succeeds, but the app stays locked and the setup wizard stays closed until a later build can create the Access application. Add **Account Settings: Read** as well if the policy should be built from the account's members instead of `ADMIN_EMAIL`.

### Setup wizard

Until an admin exists, every visit to the dashboard is sent to `/setup`. The wizard is only reachable through Cloudflare Access: the first identity Access vouches for presses "Bli admin" and is stored as the admin in D1 (table `admin_account`). Admin only controls the wizard: everyone the Access policy lets in can still use the dashboard. The admin can run the wizard again from `/setup` ("Kör guiden igen"), which releases the admin account. Without Access the wizard is closed, never open.

Under Settings → Build → Branch control, Enable Preview Builds may be on. Leave the Preview command at its default, `npx wrangler preview`: it creates or updates a Preview of the branch from the `previews` block in `wrangler.jsonc`, and Previews do not inherit the production bindings (database, bucket, Secrets Store). Never use the production Deploy command for previews, because `tools/setup.mjs --workers-build` creates and migrates production resources and belongs to the production branch only. A Worker that was connected to Builds before Worker Previews existed keeps the previous preview model, which uses production settings, until you complete Cloudflare's one-time switch: in Settings → Builds, select **Set up** in the **Set up Worker Previews** banner (see Cloudflare's [Build branches guide](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)). The switch cannot be reversed, and afterward Workers Builds sets the Preview command to `npx wrangler preview`. Every setting in `wrangler.jsonc` has a comment that says what it does, why it is set that way and what it results in, with a link to Cloudflare's documentation. `wrangler.jsonc` keeps both `workers.dev` addresses on (`workers_dev` for production, `preview_urls` for Previews), because every production deploy sets both to what the file says and undoes a different setting made in the dashboard. Both are public until Cloudflare Access protects them, and the production one serves the production resources without the zone rules of the custom domain (with `AUTH=password` that includes the password sign-in). Without `PUBLIC_HOST`, setup creates the Access application for the production `workers.dev` host itself; with a custom host it protects only that host, so protect the production `workers.dev` address and the Preview URLs under the Worker's Domains → Worker URL: for an existing Worker before merging a change that turns them on, for a new one right after the first deploy. Cloudflare Access can protect them in three ways: for every Worker in the account (Workers & Pages → Access), for this Worker (Domains → Worker URL, with "All traffic" or "Previews only"), or per host name in Zero Trust. A Worker-level policy for all traffic also covers the custom domain, and the most specific application wins (host name, then Worker, then account). Each Access application signs its tokens with its own audience tag, so put the tag of every application in front of the app in `CF_ACCESS_AUD`, separated by commas; a token from an application that is not listed is refused (a 403 page in the browser, 401 from the API). The file has no Preview route. Its `previews` block turns Workers Caching off and keeps the Previews' own logs, traces and Issues, but has no database, bucket or Secrets Store binding, so it has no `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` either. The preview URL stays locked (503 "Autentisering är inte redo") until both Access variables are set under `previews.vars`; keep it behind Cloudflare Access.
