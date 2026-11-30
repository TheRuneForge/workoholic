// Public listener of the container. `wrangler dev` answers /cdn-cgi/* itself
// (scheduled triggers, the local explorer API for D1, the inspector), before the
// Worker's authentication runs, so wrangler only listens on loopback and this
// gateway forwards everything except those paths. scheduler.mjs talks to wrangler directly on loopback.
import http from "node:http";
import net from "node:net";

const listenPort = Number(process.env.PORT || 8787);
const targetPort = Number(process.env.INNER_PORT || 18787);
const UPSTREAM_IDLE_MS = 5 * 60 * 1000;

export function isBlockedPath(rawUrl) {
  // Not `new URL()`: it reads "//cdn-cgi/..." as a host name. Take the raw path,
  // decode it, collapse slashes and resolve dot segments before comparing.
  // Only origin-form targets ("/path") are forwarded. An absolute-form target
  // ("http://host/cdn-cgi/handler/...") or "*" would otherwise slip past the check.
  if (!rawUrl.startsWith("/")) return true;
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
  // Everything under /cdn-cgi/ is wrangler's own (scheduled triggers, the local
  // explorer API for D1, the inspector) and runs before the Worker's login. The
  // one exception is the Worker's own sign-out route.
  if (resolved[0] !== "cdn-cgi") return false;
  return !(resolved.length === 3 && resolved[1] === "access" && resolved[2] === "logout");
}

export function createGateway(target = targetPort) {
  const server = http.createServer((req, res) => {
    if (isBlockedPath(req.url ?? "/")) {
      res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      return;
    }
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: target,
        method: req.method,
        path: req.url,
        headers: req.headers,
        timeout: UPSTREAM_IDLE_MS,
      },
      (response) => {
        res.writeHead(response.statusCode ?? 502, response.headers);
        response.pipe(res);
      },
    );
    // A hung wrangler or a client that went away must not hold the request open.
    upstream.on("timeout", () => upstream.destroy());
    res.on("close", () => {
      if (!res.writableFinished) upstream.destroy();
    });
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
      res.end("Bad gateway");
    });
    req.pipe(upstream);
  });
  server.on("upgrade", (req, socket, head) => {
    if (isBlockedPath(req.url ?? "/")) return socket.destroy();
    const upstream = net.connect(target, "127.0.0.1", () => {
      const lines = [`${req.method} ${req.url} HTTP/1.1`];
      for (let i = 0; i < req.rawHeaders.length; i += 2) lines.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`);
      upstream.write(`${lines.join("\r\n")}\r\n\r\n`);
      upstream.write(head);
      socket.pipe(upstream).pipe(socket);
    });
    upstream.on("error", () => socket.destroy());
    socket.on("error", () => upstream.destroy());
  });
  return server;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  createGateway().listen(listenPort, "0.0.0.0", () =>
    console.log(`[gateway] listening on ${listenPort}, forwarding to 127.0.0.1:${targetPort}`),
  );
}
