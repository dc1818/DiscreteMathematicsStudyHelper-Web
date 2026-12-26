// The local and GitHub builds stay static. Only the managed checkout has a
// hosting manifest, authenticated dispatcher and a provisioned D1 database.
import { build } from "vite";
import {
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { extname } from "node:path";
const manifest = ".openai/hosting.json";
if (!existsSync(manifest) && !process.argv.includes("--verify"))
  process.exit(0);
const types = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".svg": "image/svg+xml",
};
const assets = {},
  headers = {};
for (const file of readdirSync("dist", { recursive: true })) {
  const type = types[extname(file)];
  if (!type && !file.endsWith("LICENSE")) continue;
  assets["/" + file.replaceAll("\\", "/")] = {
    type: type ?? "text/plain",
    text: readFileSync("dist/" + file, "utf8"),
  };
}
let current;
for (const line of readFileSync("dist/_headers", "utf8").trim().split("\n")) {
  if (!line.trim()) continue;
  if (line.startsWith("/")) current = headers[line] = {};
  else {
    const colon = line.indexOf(":");
    current[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
}
const bundle = await build({
  configFile: false,
  plugins: [
    {
      name: "study-assets",
      resolveId: (id) => (id === "virtual:study-assets" ? id : null),
      load: (id) =>
        id === "virtual:study-assets"
          ? "export const assets=" +
            JSON.stringify(assets) +
            ";export const headers=" +
            JSON.stringify(headers)
          : null,
    },
  ],
  build: {
    write: false,
    minify: false,
    target: "es2022",
    lib: { entry: "worker/index.js", formats: ["es"] },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const files = [bundle].flat().flatMap((result) => result.output);
if (files.length !== 1 || files[0].type !== "chunk")
  throw Error("Expected one Worker module");
if (process.argv.includes("--verify")) {
  const entry = await import(
    "data:text/javascript;base64," +
      Buffer.from(files[0].code).toString("base64")
  );
  for (const file of Object.keys(assets)) {
    const response = await entry.default.fetch(
      new Request("https://local.test" + file),
      {},
    );
    if (
      response.status !== 200 ||
      (await response.text()) !== assets[file].text
    )
      throw Error("Bad response " + file);
  }
  const anon = await entry.default.fetch(
    new Request("https://local.test/api/progress"),
    {},
  );
  if (anon.status !== 401) throw Error("Expected authentication");
  console.log(
    "Verified Worker responses for",
    Object.keys(assets).length,
    "files and anonymous API access",
  );
} else {
  rmSync("dist", { recursive: true, force: true });
  mkdirSync("dist/server", { recursive: true });
  mkdirSync("dist/.openai", { recursive: true });
  writeFileSync("dist/server/index.js", files[0].code);
  copyFileSync(manifest, "dist/" + manifest);
}
