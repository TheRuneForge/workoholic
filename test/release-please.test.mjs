import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import test from "node:test";

const workflow = readFileSync(new URL("../.github/workflows/release-please.yml", import.meta.url), "utf8");

// Run the workflow's actual shell block. Keep the extraction scoped to this
// step and its indented run block so later steps cannot become part of the test.
function validationScript() {
  const step = workflow.match(/^      - name: Validate release pull request\s*\n((?:^ {8}[^\n]*\n|^\n)*)/m);
  const run = step?.[1].match(/^        run: \|\n((?:^ {10}[^\n]*\n|^\n)+)/m);
  assert.ok(run, "release workflow must contain the validation shell step");
  return run[1].replace(/^ {10}/gm, "");
}

function validate(t, { pulls = [], builds = {}, fail } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "release-please-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const calls = join(dir, "calls.jsonl");
  writeFileSync(calls, "");
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node
const { appendFileSync } = require("node:fs");
const args = process.argv.slice(2);
appendFileSync("calls.jsonl", JSON.stringify(args) + "\\n");
const { pulls, builds, fail } = JSON.parse(process.env.RELEASE_FIXTURE);
const command = args.slice(0, 2).join(" ");
if (command === fail) {
  console.error(command + " failed");
  process.exit(7);
}
switch (command) {
  case "pr list":
    for (const [branch, head] of pulls) console.log(branch + "\\t" + head);
    break;
  case "run list": {
    const branch = args[args.indexOf("--branch") + 1];
    console.log(Object.hasOwn(builds, branch) ? builds[branch] : "");
    break;
  }
  case "workflow run":
    break;
  default:
    throw new Error("Unexpected gh command: " + command);
}
`, { mode: 0o755 });

  writeFileSync(join(dir, "validation.sh"), validationScript(), { mode: 0o600 });
  const result = spawnSync("sh", ["-e", "validation.sh"], {
    cwd: dir,
    encoding: "utf8",
    env: {
      PATH: `${dir}${delimiter}${process.env.PATH}`,
      RELEASE_FIXTURE: JSON.stringify({ pulls, builds, fail }),
    },
    timeout: 5_000,
  });
  assert.ifError(result.error);
  const [list, ...actions] = readFileSync(calls, "utf8").trimEnd().split("\n").map(JSON.parse);
  // The fake returns the TSV that gh emits after applying this query.
  assert.deepEqual(list.slice(0, -1), [
    "pr", "list", "--state", "open", "--base", "main", "--json", "headRefName,headRefOid", "--jq",
  ]);
  assert.match(list.at(-1), /startswith\("release-please--branches--main"\)/);
  return { ...result, actions };
}

const existing = "release-please--branches--main";
const updated = "release-please--branches--main--components--cli";
const unbuilt = "release-please--branches--main--components--web";
const head = "a".repeat(40);
const previous = "b".repeat(40);
const lookup = (branch) => [
  "run", "list", "--workflow", "ci.yml", "--branch", branch, "--limit", "1", "--json", "headSha",
  "--jq", '.[0].headSha // ""',
];
const dispatch = (branch) => ["workflow", "run", "ci.yml", "--ref", branch];

test("does not look up or dispatch CI when there are no open release PRs", (t) => {
  const result = validate(t);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.actions, []);
});

test("dispatches CI only for release branch heads that have no current build", (t) => {
  const result = validate(t, {
    pulls: [[existing, head], [updated, head], [unbuilt, previous]],
    builds: { [existing]: head, [updated]: previous },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.actions, [
    lookup(existing),
    lookup(updated), dispatch(updated),
    lookup(unbuilt), dispatch(unbuilt),
  ]);
});

for (const command of ["pr list", "run list", "workflow run"]) {
  test(`fails the validation step when gh ${command} fails`, (t) => {
    const result = validate(t, { pulls: [[existing, head]], fail: command });
    assert.equal(result.status, 7, result.stderr);
    assert.ok(result.stderr.includes(`${command} failed`));
    assert.deepEqual(result.actions, {
      "pr list": [],
      "run list": [lookup(existing)],
      "workflow run": [lookup(existing), dispatch(existing)],
    }[command]);
  });
}
