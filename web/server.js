/** Runs the page and the functions together on this computer: npm run web */
import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4" };
const MAX_BYTES = 20_000;

export function createSite(understand, guardian, more = {}) {
  const functions = { "/api/understand": understand, "/api/guardian": guardian, ...more };
  // The same safety headers as on Vercel.
  const { headers } = JSON.parse(readFileSync(new URL("vercel.json", root), "utf8")).headers[0];
  return createServer(async (req, res) => {
    for (const { key, value } of headers) res.setHeader(key, value);
    const end = (status, body = "", type = "text/plain") => res.writeHead(status, { "content-type": type }).end(body);
    try {
      const path = new URL(req.url, "http://localhost").pathname;
      if (Object.hasOwn(functions, path)) {
        if (req.method !== "POST") return end(405);
        const parts = [];
        let size = 0;
        for await (const part of req) {
          if ((size += part.length) > MAX_BYTES) return end(413);
          parts.push(part);
        }
        const sent = new Headers({ "x-real-ip": req.socket.remoteAddress ?? "unknown" });
        for (const name of ["content-type", "sec-fetch-site", "authorization"]) if (req.headers[name]) sent.set(name, req.headers[name]);
        const answer = await functions[path](new Request(`http://localhost${path}`, { method: "POST", headers: sent, body: Buffer.concat(parts) }));
        return res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
      }
      if (req.method !== "GET" && req.method !== "HEAD") return end(405);
      const name = path === "/" ? "index.html" : path.slice(1);
      // Only files that are really in public/ can be opened.
      const files = readdirSync(new URL("public/", root), { recursive: true }).map((file) => file.replaceAll("\\", "/"));
      if (!TYPES[extname(name)] || !files.includes(name)) return end(404, "Not found");
      res.setHeader("cache-control", "no-store");
      return end(200, readFileSync(new URL(`public/${name}`, root)), TYPES[extname(name)]);
    } catch {
      return res.headersSent ? res.end() : end(500, "Something went wrong");
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [understand, guardian, find, place, ask] = await Promise.all(["understand", "guardian", "find", "place", "ask"].map((name) => import(`../api/${name}.js`)));
  const port = Number(process.env.PORT) || 3000;
  createSite(understand.POST, guardian.POST, { "/api/find": find.POST, "/api/place": place.POST, "/api/ask": ask.POST })
    .on("error", (error) => {
      console.error(error.code === "EADDRINUSE" ? `Port ${port} is already in use. Close the other program first.` : `Could not start (${error.code}).`);
      process.exit(1);
    })
    // Only this computer can open it.
    .listen(port, "127.0.0.1", () => {
      console.log(`ThiefMind is running: http://localhost:${port}`);
      console.log(process.env.GEMINI_API_KEY ? "AI: on" : "AI: off (no GEMINI_API_KEY in .env.local). The website still works.");
      console.log("Press Ctrl+C to stop.");
    });
}
