import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";

const cspScript = fileURLToPath(new URL("../tools/csp-hashes.mjs", import.meta.url));

const fixture = () => {
  const root = mkdtempSync(join(tmpdir(), "docs-site-"));
  copyFileSync(cspScript, join(root, "csp-hashes.mjs"));
  writeFileSync(join(root, "README.md"), "# Fixture\n");
  writeFileSync(join(root, "zensical.toml"), "repo_url: https://example.test/repo\n");
  return root;
};

const run = (root, ...args) =>
  spawnSync(process.execPath, [join(root, "csp-hashes.mjs"), ...args.slice(1)], { cwd: root, encoding: "utf8" });

test("CSP scanning ignores symlinked HTML files", (t) => {
  const root = fixture();
  const outside = mkdtempSync(join(tmpdir(), "docs-site-csp-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });
  mkdirSync(join(root, "build"));
  writeFileSync(join(root, "build/inside.html"), "<script>inside()</script>");
  writeFileSync(join(outside, "outside.html"), "<script>outside()</script>");
  symlinkSync(join(outside, "outside.html"), join(root, "build/outside.html"));

  const result = run(root, "--csp-hashes", "build");
  assert.equal(result.status, 0, result.stderr);
  const insideHash = createHash("sha256").update("inside()").digest("base64");
  const outsideHash = createHash("sha256").update("outside()").digest("base64");
  assert.ok(result.stdout.includes(insideHash));
  assert.ok(!result.stdout.includes(outsideHash));
});

test("CSP scanning requires an explicit directory argument", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const result = run(root, "--csp-hashes");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /scan directory is required/);
});

test("CSP scanning can scan the workspace root", (t) => {
  const root = fixture();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "index.html"), "<script>root()</script>");

  const result = run(root, "--csp-hashes", ".");
  assert.equal(result.status, 0, result.stderr);
  const rootHash = createHash("sha256").update("root()").digest("base64");
  assert.ok(result.stdout.includes(rootHash));
});

test("CSP scanning rejects a directory outside the workspace", (t) => {
  const root = fixture();
  const outside = mkdtempSync(join(tmpdir(), "docs-site-csp-outside-"));
  t.after(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  const result = run(root, "--csp-hashes", outside);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /within the current working directory/);
});

