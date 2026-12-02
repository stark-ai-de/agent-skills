import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

const result = await build({
  entryPoints: [path.resolve(root, "src/reader/app.ts")],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  // The host bridge's debug messages include full tool arguments and results.
  drop: ["console"],
  write: false,
});

await build({
  entryPoints: [path.resolve(root, "src/format-worker.ts")],
  bundle: true,
  minify: true,
  format: "esm",
  platform: "node",
  target: "node24",
  outfile: path.resolve(root, "dist/format-worker.js"),
});

const [template, css] = await Promise.all([
  readFile(path.resolve(root, "src/reader/index.html"), "utf-8"),
  readFile(path.resolve(root, "src/reader/style.css"), "utf-8"),
]);

const javascript = result.outputFiles[0].text;

const html = template
  .replace("/*__READER_CSS__*/", () => css)
  .replace("/*__READER_JS__*/", () => javascript);

// HTML parsers terminate an inline module at the first closing script tag.
// Verify that the delivered module contains exactly the bytes esbuild produced.
if (
  html.match(/<script type="module">\s*(?<module>[\s\S]*?)<\/script>/iu)?.groups?.module.trim() !==
  javascript.trim()
) {
  throw new Error("The generated Reader HTML does not preserve the bundled module.");
}

const retained = gunzipSync(await readFile(path.resolve(root, "resources/reader-1.0.0.html.gz")));

const inventory = JSON.parse(
  await readFile(path.resolve(root, "resources/retained.json"), "utf-8"),
);

const versions = { "1.0.0": retained, "1.0.1": html };

for (const [version, bytes] of Object.entries(versions)) {
  const uri = `ui://stark-ai-focus/reader/${version}.html`;

  if (inventory[uri] !== createHash("sha256").update(bytes).digest("hex")) {
    throw new Error(`Immutable Reader ${version} differs from the accepted resource digest.`);
  }
}

await writeFile(path.resolve(root, "dist/reader-1.0.0.html"), retained);

await writeFile(path.resolve(root, "dist/reader-1.0.1.html"), html);
