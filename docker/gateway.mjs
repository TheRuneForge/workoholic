// Public listener of the container. `wrangler dev` answers /cdn-cgi/* itself
// (scheduled triggers, the local explorer API for D1, the inspector) before the
// Worker's authentication runs. wrangler therefore listens on loopback only and
// this gateway is the only way in: it forwards origin-form requests and refuses
// everything under /cdn-cgi/ except the Worker's own sign-out route.
// scheduler.mjs talks to wrangler directly on loopback.
import http from "node:http";
import { pipeline } from "node:stream";

const listenPort = Number(process.env.PORT || 8787);
const targetPort = Number(process.env.INNER_PORT || 18787);
const UPSTREAM_IDLE_MS = 5 * 60 * 1000;
const UPGRADE_HANDSHAKE_MS = 30 * 1000;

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

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

// Connection-specific headers belong to one hop. Drop the fixed ones and every
// header that `Connection` names. Upgrade requests keep theirs (see below).
// A client cannot use `Connection` to strip these end-to-end headers.
const END_TO_END = new Set(["host", "content-length", "content-type", "cookie", "authorization", "origin"]);

export function withoutHopByHop(headers) {
  const named = String(headers.connection ?? "")
    .split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name) => name && !END_TO_END.has(name));
  const kept = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!HOP_BY_HOP.has(name) && !named.includes(name)) kept[name] = value;
  }
  return kept;
}

function upstreamOptions(req, target, headers) {
  return {
    host: "127.0.0.1",
    port: target,
    method: req.method,
    path: req.url,
    headers,
  };
}

export function createGateway(target = targetPort) {
  const server = http.createServer((req, res) => {
    if (isBlockedPath(req.url ?? "")) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      return;
    }
    // The body is streamed, so a chunked request keeps its framing for every
    // method, not only those Node chunks by default.
    const headers = withoutHopByHop(req.headers);
    const coding = String(req.headers["transfer-encoding"] ?? "");
    if (/(^|,)\s*chunked\s*$/i.test(coding)) headers["transfer-encoding"] = coding;
    const upstream = http.request(
      { ...upstreamOptions(req, target, headers), timeout: UPSTREAM_IDLE_MS },
      (response) => {
        const out = withoutHopByHop(response.headers);
        // A 426 must still say which protocol to upgrade to.
        if (response.statusCode === 426 && response.headers.upgrade) {
          out.upgrade = response.headers.upgrade;
          out.connection = "Upgrade";
        }
        res.writeHead(response.statusCode ?? 502, out);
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
    const upstream = http.request(upstreamOptions(req, target, req.headers));
    // A handshake that never completes, or a client that already left, must not
    // keep the upstream request alive.
    const handshake = setTimeout(() => upstream.destroy(), UPGRADE_HANDSHAKE_MS);
    upstream.on("close", () => clearTimeout(handshake));
    socket.on("close", () => upstream.destroy());
    upstream.on("upgrade", (response, upstreamSocket, upstreamHead) => {
      clearTimeout(handshake);
      const lines = [`HTTP/1.1 101 ${response.statusMessage || "Switching Protocols"}`];
      for (let i = 0; i < response.rawHeaders.length; i += 2) {
        lines.push(`${response.rawHeaders[i]}: ${response.rawHeaders[i + 1]}`);
      }
      socket.write(`${lines.join("\r\n")}\r\n\r\n`);
      socket.write(upstreamHead);
      upstreamSocket.write(head);
      // pipeline ends each side after the other has flushed, and destroys both
      // when one of them dies, so a final frame is not cut off.
      pipeline(socket, upstreamSocket, () => {});
      pipeline(upstreamSocket, socket, () => {});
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
