// Public listener of the container. `wrangler dev` answers /cdn-cgi/* itself
// (scheduled triggers, the local explorer API for D1, the inspector) before the
// Worker's authentication runs. wrangler therefore listens on loopback only and
// this gateway is the only way in: it forwards origin-form requests and refuses
// everything under /cdn-cgi/ except the Worker's own sign-out route.
// scheduler.mjs talks to wrangler directly on loopback.
import http from "node:http";

const listenPort = Number(process.env.PORT || 8787);
const targetPort = Number(process.env.INNER_PORT || 18787);
const UPSTREAM_IDLE_MS = 5 * 60 * 1000;

export function isBlockedPath(rawUrl) {
  // Only origin-form targets ("/path") are forwarded. An absolute-form target
  // ("http://host/cdn-cgi/...") or "*" would otherwise slip past the check.
  if (!rawUrl.startsWith("/")) return true;
  // Not `new URL()`: it reads "//cdn-cgi/..." as a host name. Decode the raw
  // path, collapse slashes and resolve dot segments before comparing.
  let path;
  try {
    path = decodeURIComponent(rawUrl.split(/[?#]/)[0]);
  } catch {
    return true;
  }
  const resolved = [];
  for (const segment of path.toLowerCase().split(/[/\\]+/)) {
    if (segment === "" || segment === ".") continue;
    if (segment === "..") resolved.pop();
    else resolved.push(segment);
  }
  // `wrangler dev --test-scheduled` also answers /__scheduled before the Worker.
  if (resolved[0] === "__scheduled") return true;
  if (resolved[0] !== "cdn-cgi") return false;
  return !(resolved.length === 3 && resolved[1] === "access" && resolved[2] === "logout");
}

function upstreamOptions(req, target) {
  return {
    host: "127.0.0.1",
    port: target,
    method: req.method,
    path: req.url,
    headers: req.headers,
  };
}

export function createGateway(target = targetPort) {
  const server = http.createServer((req, res) => {
    if (isBlockedPath(req.url ?? "")) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      return;
    }
    const upstream = http.request(
      { ...upstreamOptions(req, target), timeout: UPSTREAM_IDLE_MS },
      (response) => {
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.on("error", () => res.destroy());
        response.on("aborted", () => res.destroy());
        response.pipe(res);
      },
    );
    // A hung wrangler or a client that went away must not hold the request open.
    // Once headers are sent, the client connection is cut so a partial body is
    // not taken for a complete one.
    upstream.on("timeout", () => {
      upstream.destroy();
      if (res.headersSent) res.destroy();
    });
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
    });
    upstream.on("error", () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { "content-type": "text/plain" }).end("Bad gateway");
    });
    req.pipe(upstream);
  });

  // Tunnel an upgrade only after the upstream has answered 101. If it declines,
  // the client connection is closed, so nothing can be pipelined past the check.
  server.on("upgrade", (req, socket, head) => {
    if (isBlockedPath(req.url ?? "")) return socket.destroy();
    const upstream = http.request(upstreamOptions(req, target));
    upstream.on("upgrade", (response, upstreamSocket, upstreamHead) => {
      const lines = [`HTTP/1.1 101 ${response.statusMessage || "Switching Protocols"}`];
      for (let i = 0; i < response.rawHeaders.length; i += 2) {
        lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`);
      }
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      socket.write(upstreamHead);
      upstreamSocket.write(head);
      socket.pipe(upstreamSocket).pipe(socket);
      socket.on("error", () => upstreamSocket.destroy());
      upstreamSocket.on("error", () => socket.destroy());
    });
    upstream.on("response", (response) => {
      response.resume();
      socket.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
    });
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
    upstream.end();
  });
  return server;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  createGateway().listen(listenPort, "0.0.0.0", () =>
    console.log(`[gateway] listening on ${listenPort}, forwarding to 127.0.0.1:${targetPort}`),
  );
}
