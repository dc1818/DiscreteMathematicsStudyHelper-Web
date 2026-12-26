// Run the built site on loopback using Node.js, without npm dependencies.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
const dist = new URL("./dist/", import.meta.url);
const index = readFileSync(new URL("index.html", dist));
const types = {
  js: "text/javascript",
  mjs: "text/javascript",
  css: "text/css",
  html: "text/html; charset=utf-8",
  svg: "image/svg+xml",
};
const policies = {};
let group;
for (const line of readFileSync(new URL("_headers", dist), "utf8")
  .trim()
  .split("\n")) {
  if (line.startsWith("/")) group = policies[line] = {};
  else if (line.trim()) {
    const colon = line.indexOf(":");
    group[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
}
const origin = "http://127.0.0.1:4173";
const server = createServer((req, res) => {
  if (
    req.headers.host !== "127.0.0.1:4173" ||
    !["GET", "HEAD"].includes(req.method)
  )
    return res.writeHead(403).end();
  const path = req.url.split("?")[0].replace(/\/$/, "/index.html");
  const headers = { ...policies["/*"], ...policies[path] };
  if (path === "/" || path === "/index.html")
    return res
      .writeHead(200, {
        ...headers,
        "Content-Type": "text/html; charset=utf-8",
      })
      .end(index);
  const match = path.match(
    /^\/(?:assets\/|interview\/(?:assets\/)?)[\w.-]+\.(js|mjs|css|svg|html)$/,
  );
  if (match) {
    try {
      const data = readFileSync(new URL(path.slice(1), dist));
      return res
        .writeHead(200, { ...headers, "Content-Type": types[match[1]] })
        .end(data);
    } catch {}
  }
  res.writeHead(404).end();
});
server.on("error", (err) => {
  console.error(
    err.code === "EADDRINUSE"
      ? "Port 4173 is in use. Close the previous preview and try again."
      : err.message,
  );
  process.exitCode = 1;
});
server.listen(4173, "127.0.0.1", () => {
  console.log(
    "Study Helper is running at " + origin + " — press Ctrl+C to stop.",
  );
  if (process.platform === "win32")
    execFile("rundll32.exe", ["url.dll,FileProtocolHandler", origin]);
});
