# Set up on Cloudflare

All you need is a temporary token and your domain name. A script creates the resources, fills in the configuration and deploys.

1. **Enable R2** once in the Cloudflare dashboard (R2). It cannot be done through the API.
2. **Create a temporary token** with [this prefilled link](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_r2%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_kv_storage%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=*&zoneId=all&name=Workoholic%20setup%20(temporary)). It must be a **user token** (under My Profile). The Workers Builds API does not accept account-owned tokens, so with one the script cannot set the build commands. The link only fills in the form, and entries that are not recognised are dropped without an error, so check that D1, R2, Workers Scripts and Workers KV Storage show up. Add **Secrets Store: Edit**, **Workers KV Storage: Edit**, **Workers CI: Edit** (so the script can set the build commands) and, for a custom domain, **Workers Routes: Edit** (zone) yourself. The link sets the scope to all accounts and all zones. Under Account Resources, select only the account you use for Workoholic, then submit the form.
3. Run:

   ```sh
   cp setup.example.env setup.env      # fill in CLOUDFLARE_API_TOKEN and PUBLIC_HOST
   npm ci --legacy-peer-deps
   npm run setup:cloudflare -- --check       # shows what would be created, changes nothing
   npm run setup:cloudflare               # creates D1, R2 and the key, migrates and deploys
   ```

4. A generated sign-in password is written to `.setup-secrets` (readable by the owner only). Save it and delete the file. KV also holds a temporary copy (namespace `workoholic-config`, key `first-login`); delete that key too once all setup runs have finished. If the file is missing after an interrupted run, the password is in that KV key.
5. Connect the repo under Workers & Pages → workoholic → Settings → Builds and run `npm run setup:cloudflare` again (the token is still needed). The script then sets the build and deploy commands itself. The settings (no secrets) are stored in a KV namespace, `workoholic-config`, and the build reads them from there, so no build variables are needed. Without the **Workers CI: Edit** permission the script prints the two commands to fill in by hand instead. If the build cannot read or write KV, grant the selected Build token **Workers KV Storage: Edit** and rerun setup; build variables do not bypass the KV access requirement. **Delete the temporary token** in the dashboard only once this step is done.

The script is safe to run again: existing resources are reused, and the encryption key `WORKOHOLIC_CONFIG_KEY` is never replaced.

**Afterwards**
- **Running setup again:** for the first setup and for changing settings, for example switching login to Cloudflare Access (`AUTH=access` plus `CF_ACCESS_TEAM_DOMAIN` and `CF_ACCESS_AUD` in `setup.env`). A rerun needs a token with the setup permissions (D1, R2, Workers Scripts, Workers KV, Secrets Store and Workers CI). If you deleted the first one, create a new one with the link in step 2. Only one run at a time is allowed per checkout (`.setup-lock`). If you run the script from several checkouts, coordinate the runs yourself, otherwise two passwords can be generated and only the last one works.
- **Code changes and new migrations** on a running installation go through Workers Builds. If the build stops at the migration step, the default Workers Builds token may lack D1 access. Pick your own token with D1: Edit, Workers Scripts: Edit, Workers KV Storage: Edit and Secrets Store: Edit under Settings → Builds → API token. The build reads and writes the settings in KV and needs Secrets Store access for the configuration key.
- **Further secrets**, for example `STUDENTCONSULTING_EMAIL` and `STUDENTCONSULTING_PASSWORD`, go in the file `secrets.env` (`NAME=value` lines, git-ignored) and are sent with `npm run secrets:push`. Only the names are printed. A token with Workers Scripts: Edit as `CLOUDFLARE_API_TOKEN` in `setup.env` is enough.
- **Requirements:** Node 22.12 or newer (Node loads `setup.env` with `--env-file-if-exists`) and macOS, Linux or WSL. The scripts do not run directly on Windows.

`docker/entrypoint.sh` renders and starts the app from environment variables in a container, with data in `/data`.
