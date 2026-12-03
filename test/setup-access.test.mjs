// tools/setup.mjs checks the Cloudflare Access values before it calls the
// Cloudflare API, so these runs never leave the machine: a rejected value stops
// the script at once, and an accepted one only gets as far as the first API call,
// which fails because the environment below has no network proxy or real token.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "..");
const A = "a".repeat(64);
const B = "b".repeat(64);
const AUD_ERROR = /CF_ACCESS_AUD must be one Access audience tag/;
const TEAM_ERROR = /CF_ACCESS_TEAM_DOMAIN must look like/;

function setup(values) {
  return spawnSync(process.execPath, [join(root, "tools/setup.mjs"), "--check"], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      CLOUDFLARE_API_TOKEN: "x".repeat(40),
      PUBLIC_HOST: "app.example.com",
      AUTH: "access",
      CF_ACCESS_TEAM_DOMAIN: "yourteam.cloudflareaccess.com",
      ...values,
    },
  });
}

test("setup accepts one Access audience tag or a comma-separated list of up to ten", () => {
  for (const aud of [A, `${A},${B}`, Array.from({ length: 10 }, (_, i) => i.toString(16).repeat(64)).join(",")]) {
    const run = setup({ CF_ACCESS_AUD: aud });
    assert.doesNotMatch(run.stderr, AUD_ERROR, aud);
    assert.doesNotMatch(run.stderr, TEAM_ERROR, aud);
  }
});

test("setup refuses a malformed Access audience list before calling Cloudflare", () => {
  for (const aud of [
    `${A}, ${B}`,
    `${A},`,
    `,${A}`,
    `${A},,${B}`,
    "not-a-tag",
    A.toUpperCase(),
    Array.from({ length: 11 }, (_, i) => i.toString(16).repeat(64)).join(","),
  ]) {
    const run = setup({ CF_ACCESS_AUD: aud });
    assert.equal(run.status, 1, aud);
    assert.match(run.stderr, AUD_ERROR, aud);
  }
});

test("setup refuses an Access team domain that is not a cloudflareaccess.com name", () => {
  const run = setup({ CF_ACCESS_AUD: A, CF_ACCESS_TEAM_DOMAIN: "evil.example.com" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, TEAM_ERROR);
});

test("password sign-in ignores the Access values, as it did before", () => {
  const run = setup({ AUTH: "password", CF_ACCESS_AUD: "not-a-tag", CF_ACCESS_TEAM_DOMAIN: "evil.example.com" });
  assert.doesNotMatch(run.stderr, AUD_ERROR);
  assert.doesNotMatch(run.stderr, TEAM_ERROR);
});
