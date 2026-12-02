import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const result = await build({
  entryPoints: [resolve(root, "src/reader/app.ts")],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  write: false,
});
await build({
  entryPoints: [resolve(root, "src/format-worker.ts")],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "node",
  target: "node24",
  outfile: resolve(root, "dist/format-worker.js"),
});
const [template, css] = await Promise.all([
  readFile(resolve(root, "src/reader/index.html"), "utf8"),
  readFile(resolve(root, "src/reader/style.css"), "utf8"),
]);
await writeFile(
  resolve(root, "dist/reader-1.0.0.html"),
  template
    .replace("/*__READER_CSS__*/", css)
    .replace("/*__READER_JS__*/", result.outputFiles[0].text),
);
