import assert from "node:assert/strict";
import http from "node:http";
import net from "node:net";
import test from "node:test";
import { createGateway, isBlockedPath, withoutHopByHop } from "../docker/gateway.mjs";

const listen = (server) => new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });

test("blocks wrangler's own /cdn-cgi/ routes in every spelling", () => {
  for (const path of [
    "/cdn-cgi/handler/scheduled?cron=x",
    "/CDN-CGI/handler/scheduled",
    "/cdn-cgi/%68andler/scheduled",
    "//cdn-cgi/handler/scheduled",
    "/a/../cdn-cgi/handler/scheduled",
    "/cdn-cgi/explorer",
    "/cdn-cgi/local/explorer/api/d1",
    "/cdn-cgi/mf/scheduled",
    "/cdn-cgi/",
    "/__scheduled?cron=0+9+10-13+*+*",
    "/__SCHEDULED",
    "/cdn-cgi/access/logout/x",
    "http://example.com/cdn-cgi/handler/scheduled",
    "*",
    "/%zz",
  ]) {
    assert.equal(isBlockedPath(path), true, path);
  }
  assert.equal(isBlockedPath("/cdn-cgi/access/logout"), false);
  assert.equal(isBlockedPath("/api/runs"), false);
});

test("forwards other requests and answers 404 for /cdn-cgi/ routes", async () => {
  const seen = [];
  let seenHeaders = {};
  const upstream = http.createServer((req, res) => {
    seen.push(req.url);
    seenHeaders = req.headers;
    res.writeHead(200, { "content-type": "text/plain" }).end("upstream");
  });
  await listen(upstream);
  const gateway = createGateway(upstream.address().port);
  await listen(gateway);
  const base = `http://127.0.0.1:${gateway.address().port}`;
  try {
    assert.equal(await (await fetch(`${base}/api/x`)).text(), "upstream");
    await new Promise((resolve, reject) => {
      const r = http.request(
        `${base}/api/y`,
        { headers: { connection: "x-hop, keep-alive", "x-hop": "1", cookie: "a=b" } },
        (res) => { res.resume(); res.on("end", resolve); },
      );
      r.on("error", reject);
      r.end();
    });
    assert.equal(seenHeaders["x-hop"], undefined);
    assert.equal(seenHeaders.cookie, "a=b");
    seen.pop();
    assert.equal((await fetch(`${base}/cdn-cgi/handler/scheduled`)).status, 404);
    assert.deepEqual(seen, ["/api/x"]);
  } finally {
    gateway.close();
    upstream.close();
  }
});

test("closes the connection when the upstream declines an upgrade", async () => {
  const upstream = http.createServer((_req, res) => res.end("no upgrade"));
  await listen(upstream);
  const gateway = createGateway(upstream.address().port);
  await listen(gateway);
  try {
    const answer = await new Promise((resolve, reject) => {
      const socket = net.connect(gateway.address().port, "127.0.0.1", () =>
        socket.write(
          "GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n" +
            "GET /cdn-cgi/handler/scheduled HTTP/1.1\r\nHost: x\r\n\r\n",
        ),
      );
      let data = "";
      socket.on("data", (chunk) => (data += chunk));
      socket.on("close", () => resolve(data));
      socket.on("error", reject);
    });
    assert.match(answer, /502/);
    assert.doesNotMatch(answer, /no upgrade/);
  } finally {
    gateway.close();
    upstream.close();
  }
});

test("drops hop-by-hop headers and the headers Connection names", () => {
  assert.deepEqual(
    withoutHopByHop({
      connection: "keep-alive, x-hop",
      "keep-alive": "timeout=5",
      "x-hop": "value",
      "transfer-encoding": "chunked",
      upgrade: "websocket",
      cookie: "a=b",
      "x-keep": "1",
    }),
    { cookie: "a=b", "x-keep": "1" },
  );
  assert.equal(withoutHopByHop({ connection: "host, cookie", host: "h", cookie: "c" }).host, "h");
});

test("tunnels an accepted upgrade and delivers the last bytes before closing", async () => {
  const upstream = http.createServer();
  upstream.on("upgrade", (req, socket) => {
    socket.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n");
    setTimeout(() => socket.end("last-frame"), 50);
  });
  await listen(upstream);
  const gateway = createGateway(upstream.address().port);
  await listen(gateway);
  try {
    const received = await new Promise((resolve, reject) => {
      const client = net.connect(gateway.address().port, "127.0.0.1", () => {
        client.write("GET /ws HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: test\r\n\r\n");
      });
      let data = "";
      client.on("data", (chunk) => (data += chunk));
      client.on("close", () => resolve(data));
      client.on("error", reject);
      setTimeout(() => { client.destroy(); reject(new Error("tunnel did not close")); }, 3000).unref();
    });
    assert.match(received, /^HTTP\/1\.1 101/);
    assert.ok(received.endsWith("last-frame"));
  } finally {
    gateway.close();
    upstream.close();
  }
});
