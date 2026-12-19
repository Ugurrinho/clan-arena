// Local server that behaves like the Vercel deployment: public/ as static files with the
// headers from vercel.json, and the API function behind the same rewrites.
//   node scripts/dev-server.mjs [--port 3000] [--host localhost]
import http from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback; };
const port = Number(opt("port", process.env.PORT || 3000));
const host = opt("host", "localhost");

// Load .env without a dependency.
if (existsSync(path.join(root, ".env"))) {
  for (const line of readFileSync(path.join(root, ".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}
const { default: handler } = await import("../api/index.js");
const vercel = JSON.parse(readFileSync(path.join(root, "vercel.json"), "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".hocon": "text/plain; charset=utf-8", ".md": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8" };

const toRegex = (source) => new RegExp(`^${source.replace(/[.]/g, "\\.").replace(/:(\w+)\*/g, "(?<$1>.*)").replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`);

function applyHeaders(res, pathname) {
  for (const rule of vercel.headers) {
    if (!toRegex(rule.source).test(pathname)) continue;
    for (const h of rule.headers) {
      // EXTRA_CONNECT lets a local test point the chat at a stand-in model.
      const value = h.key === "Content-Security-Policy" && process.env.EXTRA_CONNECT
        ? h.value.replace("connect-src 'self'", `connect-src 'self' ${process.env.EXTRA_CONNECT}`) : h.value;
      res.setHeader(h.key, value);
    }
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const pathname = decodeURIComponent(url.pathname);
  applyHeaders(res, pathname);
  for (const rw of vercel.rewrites) {
    const m = toRegex(rw.source).exec(pathname);
    if (m) {
      let dest = rw.destination;
      for (const [k, v] of Object.entries(m.groups || {})) dest = dest.replace(`:${k}*`, v).replace(`:${k}`, v);
      const target = new URL(dest, "http://x");
      for (const [k, v] of url.searchParams) target.searchParams.set(k, v);
      req.url = `${target.pathname}${target.search}`;
      return handler(req, res);
    }
  }
  let file = path.join(root, "public", pathname);
  if (!file.startsWith(path.join(root, "public"))) { res.statusCode = 403; return res.end(); }
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
  if (!existsSync(file)) { res.statusCode = 404; res.setHeader("Content-Type", "text/plain"); return res.end("Not found"); }
  res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
  res.setHeader("Cache-Control", "no-cache");
  createReadStream(file).pipe(res);
});
server.listen(port, host, () => console.log(`Clan Arena on http://${host.includes(":") ? `[${host}]` : host}:${port}/`));
