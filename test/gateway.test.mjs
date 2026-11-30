import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createGateway, isBlockedPath } from "../docker/gateway.mjs";

test("blocks wrangler's own handler routes in every spelling", () => {
  for (const path of [
    "/cdn-cgi/handler/scheduled?cron=x",
    "/CDN-CGI/handler/scheduled",
    "/cdn-cgi/%68andler/scheduled",
    "//cdn-cgi/handler/scheduled",
    "/a/../cdn-cgi/handler/scheduled",
    "http://example.com/cdn-cgi/handler/scheduled",
    "*",
  ]) {
    assert.equal(isBlockedPath(path), true, path);
  }
  assert.equal(isBlockedPath("/cdn-cgi/access/logout"), false);
  assert.equal(isBlockedPath("/api/runs"), false);
});

test("forwards other requests and answers 404 for the handler routes", async () => {
  const upstream = http.createServer((req, res) => res.end(`upstream ${req.url}`));
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const gateway = createGateway(upstream.address().port);
  await new Promise((resolve) => gateway.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${gateway.address().port}`;
  try {
    assert.equal(await (await fetch(`${base}/api/x`)).text(), "upstream /api/x");
    assert.equal((await fetch(`${base}/cdn-cgi/handler/scheduled`)).status, 404);
  } finally {
    gateway.close();
    upstream.close();
  }
});
