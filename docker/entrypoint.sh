#!/bin/sh
# Writes the container's wrangler config for the chosen browser, applies D1
# migrations to /data and serves the Worker. Secrets come from the container
# environment and reach wrangler through a private env file.
set -eu

# Saved settings from a one-time /data/import.env (see import-settings.sh).
# shellcheck source=import-settings.sh
. /opt/app/docker/import-settings.sh

: "${PUBLIC_URL:=http://localhost:8787}"
: "${AUTH_MODE:=password}"
: "${BROWSER_MODE:=bundled}"
case "$AUTH_MODE" in
  password)
    password=${ADMIN_PASSWORD:-}
    [ "${#password}" -ge 16 ] ||
      { echo "AUTH_MODE=password needs ADMIN_PASSWORD (at least 16 characters)." >&2; exit 1; } ;;
  cloudflare-access)
    [ -n "${CF_ACCESS_TEAM_DOMAIN:-}" ] && [ -n "${CF_ACCESS_AUD:-}" ] ||
      { echo "AUTH_MODE=cloudflare-access needs CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD." >&2; exit 1; } ;;
  *) echo "AUTH_MODE must be password or cloudflare-access." >&2; exit 1 ;;
esac
case "$BROWSER_MODE" in
  bundled) remote=false ;;
  cloudflare)
    [ -n "${CLOUDFLARE_API_TOKEN:-}" ] && [ -n "${CLOUDFLARE_ACCOUNT_ID:-}" ] ||
      { echo "BROWSER_MODE=cloudflare needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID." >&2; exit 1; }
    remote=true ;;
  *) echo "BROWSER_MODE must be bundled or cloudflare." >&2; exit 1 ;;
esac

# The configuration in D1 is encrypted with WORKOHOLIC_CONFIG_KEY. Without one, a key
# is generated once and kept in the data volume.
if [ -z "${WORKOHOLIC_CONFIG_KEY:-}" ]; then
  [ -s /data/config-key ] || (umask 077 && node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" >/data/config-key)
  WORKOHOLIC_CONFIG_KEY=$(cat /data/config-key)
fi

# Placeholder values for the rendered copy; resource ids only matter on Cloudflare.
PUBLIC_HOST=$(printf '%s' "$PUBLIC_URL" | sed 's|^[a-z]*://||; s|/.*||')
export PUBLIC_HOST
export CF_ACCESS_TEAM_DOMAIN="${CF_ACCESS_TEAM_DOMAIN:-}" CF_ACCESS_AUD="${CF_ACCESS_AUD:-}"
export D1_DATABASE_NAME=workoholic D1_DATABASE_ID=local SECRETS_STORE_ID=local
export CONFIG_NAMESPACE="${CONFIG_NAMESPACE:-Workoholic}" SITE_FAMILY="${SITE_FAMILY:-Skog}"
export THEME_KEY_PREFIX="${THEME_KEY_PREFIX:-workoholic}" THEME_COOKIE_DOMAIN="${THEME_COOKIE_DOMAIN:-}"

app=/opt/app
values=$(mktemp)
sed -n 's/^\([A-Z][A-Z0-9_]*\)=.*/\1/p' "$app/cloudflare.example.env" | while read -r name; do
  printf '%s=%s\n' "$name" "$(printenv "$name" || true)"
done >"$values"
site=/srv/site
RENDER_OUT_ROOT=/srv node /opt/app/tools/render.mjs "$values" "$site" >/dev/null
sed "s/__BROWSER_REMOTE__/$remote/" "$site/docker/wrangler.template.jsonc" >"$site/wrangler.container.jsonc"
cd "$site"

vars=$(mktemp)
trap 'rm -f "$vars"' EXIT
chmod 600 "$vars"

# Writes NAME=value so wrangler's dotenv parser returns the value unchanged:
# '#' and spaces survive inside quotes, and single quotes are literal. Values
# the parser would alter are refused, naming only the variable: '$' (wrangler
# expands $VAR after parsing), newlines, a trailing backslash, and a value with
# both ' and a backtick.
env_line() {
  nl='
'
  case $2 in
    *'$'* | *"$nl"* | *\\)
      echo "$1 cannot contain \$ or a newline, or end with a backslash" >&2; exit 1 ;;
  esac
  case $2 in
    *"'"*)
      case $2 in
        *'`'*) echo "$1 cannot contain both ' and \`" >&2; exit 1 ;;
      esac
      printf '%s=`%s`\n' "$1" "$2" ;;
    *) printf "%s='%s'\n" "$1" "$2" ;;
  esac
}

{
  env_line PUBLIC_BASE_URL "${PUBLIC_URL%/}"
  env_line AUTH_MODE "$AUTH_MODE"
  env_line WORKOHOLIC_CONFIG_KEY "$WORKOHOLIC_CONFIG_KEY"
  for name in ADMIN_PASSWORD CF_ACCESS_TEAM_DOMAIN CF_ACCESS_AUD SMTP_HOST SMTP_PORT SMTP_USER \
    SMTP_PASSWORD NOTIFY_EMAIL_TO NOTIFY_EMAIL_FROM NOTIFY_EMAIL_MODE STUDENTCONSULTING_EMAIL \
    STUDENTCONSULTING_PASSWORD STUDENTCONSULTING_AUTOSUBMIT; do
    value=$(printenv "$name" || true)
    [ -n "$value" ] && env_line "$name" "$value"
  done
} >>"$vars"

npx wrangler d1 migrations apply DB --local --persist-to /data --config wrangler.container.jsonc

# wrangler listens on loopback only; the gateway is the public listener and does
# not forward wrangler's own /cdn-cgi/* routes (see docker/gateway.mjs).
export INNER_PORT="${INNER_PORT:-18787}"
# Not `exec`: the shell has to stay alive so the EXIT trap can remove the
# secrets file when the container stops, and it forwards the stop signal.
npx wrangler dev --local --persist-to /data --config wrangler.container.jsonc \
  --ip 127.0.0.1 --port "$INNER_PORT" --test-scheduled \
  --env-file "$vars" --show-interactive-dev-session=false &
wrangler_pid=$!
# The gateway is the only way in; if it stops, stop the container instead of
# leaving a running Worker nobody can reach.
# The health check reads the port the gateway listens on from this file; a failed
# write only leaves the check on the default port, it never stops the container.
printf '%s\n' "${PORT:-8787}" >/tmp/gateway-port || true
(node docker/gateway.mjs || true; kill "$wrangler_pid" 2>/dev/null || true) &
node docker/scheduler.mjs &
trap 'kill "$wrangler_pid" 2>/dev/null || true' TERM INT
status=0
wait "$wrangler_pid" || status=$?
# A stop signal ends the first wait early; wait again so wrangler can shut down.
if kill -0 "$wrangler_pid" 2>/dev/null; then wait "$wrangler_pid" 2>/dev/null || status=$?; fi
kill $(jobs -p) 2>/dev/null || true
exit "$status"
