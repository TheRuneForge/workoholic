import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createGateway, isBlockedPath } from "../docker/gateway.mjs";

test("blocks wrangler's own /cdn-cgi/ routes in every spelling", () => {
  for (const path of [
    "/cdn-cgi/handler/scheduled?cron=x",
    "/CDN-CGI/handler/scheduled",
    "/cdn-cgi/%68andler/scheduled",
    "//cdn-cgi/handler/scheduled",
    "/a/../cdn-cgi/handler/scheduled",
    "http://example.com/cdn-cgi/handler/scheduled",
    "*",
    "/cdn-cgi/explorer",
    "/cdn-cgi/local/explorer/api/d1",
    "/cdn-cgi/mf/scheduled",
    "/cdn-cgi/",
  ]) {
    assert.equal(isBlockedPath(path), true, path);
  }
  assert.equal(isBlockedPath("/cdn-cgi/access/logout"), false);
  assert.equal(isBlockedPath("/cdn-cgi/access/logout/x"), true);
  assert.equal(isBlockedPath("/api/runs"), false);
});

test("forwards other requests and answers 404 for the handler routes", async () => {
  const seen = [];
  const upstream = http.createServer((req, res) => {
    seen.push(req.url);
    res.writeHead(200, { "content-type": "text/plain" }).end("upstream");
  });
  await new Promise((resolve) => upstream.listen(0, "127.0.0.1", resolve));
  const gateway = createGateway(upstream.address().port);
  await new Promise((resolve) => gateway.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${gateway.address().port}`;
  try {
    assert.equal(await (await fetch(`${base}/api/x`)).text(), "upstream");
    assert.deepEqual(seen, ["/api/x"]);
    assert.equal((await fetch(`${base}/cdn-cgi/handler/scheduled`)).status, 404);
    assert.deepEqual(seen, ["/api/x"]);
  } finally {
    gateway.close();
    upstream.close();
  }
});
