import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { documentationLinks } from "./helpers/doc-links.mjs";
import { parseJsonc } from "./helpers/jsonc.mjs";

async function readWranglerConfig() {
  return parseJsonc(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
}

async function readDockerWranglerConfig() {
  const template = await readFile(new URL("../docker/wrangler.template.jsonc", import.meta.url), "utf8");
  return parseJsonc(template.replace("__BROWSER_REMOTE__", "false"));
}

// The comment lines directly above each top-level key ("  "key":") of a config file.
async function topLevelComments(file) {
  const lines = (await readFile(new URL(file, import.meta.url), "utf8")).split("\n");
  const found = [];
  for (const [index, line] of lines.entries()) {
    const key = line.match(/^ {2}"([^"]+)":/)?.[1];
    if (!key || ["$schema", "name", "main"].includes(key)) continue;
    let comment = "";
    for (let i = index - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i -= 1) comment = `${lines[i]}\n${comment}`;
    found.push([key, comment]);
  }
  return found;
}

function assertProductionObservability(config) {
  assert.equal(config.observability?.enabled, true);
  assert.equal(config.observability?.logs?.enabled, true);
  assert.equal(config.observability?.logs?.invocation_logs, true);
  assert.equal(config.observability?.logs?.head_sampling_rate, 1);
  assert.equal(config.observability?.logs?.persist, true);
  assert.equal(config.observability?.traces?.enabled, true);
  assert.equal(config.observability?.traces?.head_sampling_rate, 0.05);
  assert.equal(config.observability?.traces?.persist, true);
  assert.equal(config.observability?.issues?.enabled, true);
  assert.equal(config.observability?.redact_query_string, true);
}

test("Workoholic tracked production config cannot be sanitized into a preview-only config", async () => {
  const config = await readWranglerConfig();
  assert.equal(config.name, "workoholic");
  assertProductionObservability(config);
  assert.equal(config.observability?.enabled, true);
  assert.equal(config.observability?.logs?.enabled, true);
  assert.equal(config.observability?.logs?.invocation_logs, true);
  assert.equal(config.observability?.logs?.head_sampling_rate, 1);
  assert.equal(config.observability?.logs?.persist, true);
  assert.equal(config.observability?.traces?.enabled, true);
  assert.equal(config.observability?.traces?.head_sampling_rate, 0.05);
  assert.equal(config.observability?.traces?.persist, true);
  assert.equal(config.observability?.redact_query_string, true);
  assert.ok(config.d1_databases?.some((binding) => binding.binding === "DB"));
  assert.ok(config.r2_buckets?.some((binding) => binding.binding === "EVIDENCE"));
  assert.ok(config.routes?.some((route) => route.pattern === "__PUBLIC_HOST__"));
  assert.ok(config.triggers?.crons?.length > 0);
});

test("Workoholic authenticates with Cloudflare Access and has no GitHub auth config", async () => {
  const config = await readWranglerConfig();
  assert.equal(config.vars?.CF_ACCESS_TEAM_DOMAIN, "__CF_ACCESS_TEAM_DOMAIN__");
  assert.equal(config.vars?.CF_ACCESS_AUD, "__CF_ACCESS_AUD__");
  assert.doesNotMatch(JSON.stringify(config), /GITHUB/);
});

test("Workoholic encrypts runtime configuration with a dedicated rotating key", async () => {
  const config = await readWranglerConfig();
  const byBinding = Object.fromEntries(
    (config.secrets_store_secrets ?? []).map((item) => [item.binding, item.secret_name]),
  );
  assert.equal(byBinding.WORKOHOLIC_CONFIG_KEY, "WORKOHOLIC_CONFIG_KEY");
  // Only bound while a rotation is in progress.
  assert.equal(byBinding.WORKOHOLIC_CONFIG_KEY_PREVIOUS, undefined);
});


test("Docker Worker template enables the same production observability safeguards", async () => {
  const config = await readDockerWranglerConfig();
  assertProductionObservability(config);
});

test("every top-level setting in wrangler.jsonc is explained with a link to Cloudflare's documentation", async () => {
  const comments = await topLevelComments("../wrangler.jsonc");
  assert.ok(comments.length >= 15);
  for (const [key, comment] of comments) {
    assert.ok(documentationLinks(comment).length > 0, `${key} has no documented comment`);
  }
});

test("every top-level setting in the Docker template is explained, with a link or an anchor on the reference page", async () => {
  const template = await readFile(new URL("../docker/wrangler.template.jsonc", import.meta.url), "utf8");
  assert.ok(
    documentationLinks(template).some((url) => url.pathname === "/workers/wrangler/configuration/" && url.hash === "#inheritable-keys"),
  );
  const comments = await topLevelComments("../docker/wrangler.template.jsonc");
  assert.ok(comments.length >= 9);
  for (const [key, comment] of comments) {
    assert.ok(documentationLinks(comment).length > 0 || /Anchor: #[a-z0-9_-]+/.test(comment), `${key} has no documented comment`);
  }
});

test("comments in wrangler.jsonc stay outside the objects the renderer removes by pattern", async () => {
  // tools/render.mjs and tools/setup.mjs drop an empty route or Secrets Store entry with a regular
  // expression over the text, and fill in every __NAME__ it knows. A comment inside such an object,
  // a brace in a comment, or a placeholder name in a comment would change what they remove or fill.
  // docker/entrypoint.sh fills in the Docker template with sed in the same way.
  for (const file of ["../wrangler.jsonc", "../docker/wrangler.template.jsonc"]) {
    const text = await readFile(new URL(file, import.meta.url), "utf8");
    for (const line of text.split("\n").filter((entry) => /^\s*\/\//.test(entry))) {
      assert.doesNotMatch(line, /[{}]|__[A-Z][A-Z0-9_]*__|"WORKOHOLIC_CONFIG_KEY"/, `${file}: ${line}`);
    }
  }
});

test("Previews keep Workers Caching off and log separately, and production caching is off", async () => {
  const config = await readWranglerConfig();
  assert.equal(config.cache?.enabled, false);
  assert.equal(config.previews?.cache?.enabled, false);
  const preview = config.previews?.observability;
  assert.equal(preview?.enabled, true);
  assert.equal(preview?.logs?.enabled, true);
  assert.equal(preview?.logs?.invocation_logs, true);
  assert.equal(preview?.logs?.head_sampling_rate, 1);
  assert.equal(preview?.logs?.persist, true);
  assert.equal(preview?.traces?.enabled, true);
  assert.equal(preview?.traces?.head_sampling_rate, 1);
  assert.equal(preview?.traces?.persist, true);
  assert.equal(preview?.issues?.enabled, true);
  assert.equal(preview?.redact_query_string, true);
  // A Preview never gets production data: no database, bucket or Secrets Store binding.
  for (const binding of ["d1_databases", "r2_buckets", "secrets_store_secrets"]) {
    assert.equal(config.previews?.[binding], undefined, binding);
  }
});

test("both workers.dev addresses stay on, so a production deploy never turns them off, and previews carry no Access variables", async () => {
  const config = await readWranglerConfig();
  assert.equal(config.preview_urls, true);
  assert.equal(config.workers_dev, true);
  // Without CF_ACCESS_TEAM_DOMAIN and CF_ACCESS_AUD a preview stays locked (503), so it fails closed.
  assert.deepEqual(config.previews?.vars ?? {}, {});
});

test("the lockfile resolves ws to a release without the pong memory exhaustion (GHSA-37g9-w4hg-h9qr)", async () => {
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const versions = Object.entries(lock.packages)
    .filter(([path]) => path === "node_modules/ws" || path.endsWith("/node_modules/ws"))
    .map(([, entry]) => entry.version);

  assert.ok(versions.length > 0);
  for (const version of versions) {
    const [major, minor] = version.split(".").map(Number);
    assert.ok(major > 8 || (major === 8 && minor >= 23), `ws ${version} is vulnerable`);
  }
});

test("only a link whose host is exactly developers.cloudflare.com counts as documentation", () => {
  assert.equal(documentationLinks("// https://developers.cloudflare.com/workers/").length, 1);
  for (const text of [
    "// https://developers.cloudflare.com.example.net/workers/",
    "// https://example.net/?https://developers.cloudflare.com/workers/",
    "// https://user@example.net/developers.cloudflare.com/workers/",
    "// http://developers.cloudflare.com/workers/",
    "// https://developers.cloudflare.com/",
    "// see developers.cloudflare.com/workers/",
  ]) {
    assert.deepEqual(documentationLinks(text), [], text);
  }
});
