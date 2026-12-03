import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

const result = await build({
  entryPoints: [path.resolve(root, "src/reader/app.ts")],
  bundle: true,
  alias: {
    react: "preact/compat",
    "react-dom": "preact/compat",
    "react/jsx-runtime": "preact/jsx-runtime",
    "react/jsx-dev-runtime": "preact/jsx-dev-runtime",
  },
  outdir: path.resolve(root, "dist"),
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

const javascript = result.outputFiles.find((file) => file.path.endsWith(".js"))?.text;

if (!javascript) {
  throw new Error("Missing Reader JavaScript bundle");
}

const sdkCss = result.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";

const sdkStyles = await compile('@import "@openai/apps-sdk-ui/css";', {
  base: root,
  onDependency: () => {
    // The full build does not use a dependency watcher.
  },
});

const compiledCss = sdkStyles.build(["flex", "inline-flex", "items-center", "justify-center"]);

const html = template
  .replace("/*__READER_CSS__*/", () => [compiledCss, sdkCss, css].join("\n"))
  .replace("/*__READER_JS__*/", () => javascript);

// HTML parsers terminate an inline module at the first closing script tag.
// Verify that the delivered module contains exactly the bytes esbuild produced.
if (
  html.match(/<script type="module">\s*(?<module>[\s\S]*?)<\/script>/iu)?.groups?.module.trim() !==
  javascript.trim()
) {
  throw new Error("The generated Reader HTML does not preserve the bundled module.");
}

const inventory = JSON.parse(
  await readFile(path.resolve(root, "resources/retained.json"), "utf-8"),
);

const currentUri = "ui://stark-ai-focus/reader/1.0.3.html";

if (!Object.hasOwn(inventory, currentUri)) {
  throw new Error("The current Reader is missing from the immutable resource inventory.");
}

const emitResource = async ([uri, expected]) => {
  const match = /^ui:\/\/stark-ai-focus\/reader\/(?<version>\d+\.\d+\.\d+)\.html$/u.exec(uri);

  if (!match) {
    throw new Error(`Invalid Reader resource URI: ${uri}`);
  }

  const file = `reader-${match.groups.version}.html`;

  const bytes =
    uri === currentUri
      ? Buffer.from(html)
      : gunzipSync(await readFile(path.resolve(root, "resources", `${file}.gz`)));

  if (createHash("sha256").update(bytes).digest("hex") !== expected) {
    throw new Error(
      `Immutable Reader differs from its accepted resource digest: ${uri} (${createHash("sha256").update(bytes).digest("hex")})`,
    );
  }

  await writeFile(path.resolve(root, "dist", file), bytes);
};

await Promise.all(Object.entries(inventory).map(emitResource));
