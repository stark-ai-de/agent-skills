import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(".vercel/output/functions/api");
const service = path.resolve("packages/focus-mcp");
const retained = JSON.parse(await readFile(path.join(service, "resources/retained.json"), "utf-8"));

const filenames = Object.keys(retained).map(
  (uri) => `reader-${path.basename(new URL(uri).pathname)}`,
);

const verifyAsset = async (directory, asset) => {
  const source = path.join(service, "dist", asset);
  const destination = path.join(directory, "packages/focus-mcp/dist", asset);

  // The native builder can leave includeFiles as mappings until deployment.
  try {
    await copyFile(source, destination, constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }

  const [delivered, expected] = await Promise.all([readFile(destination), readFile(source)]);
  assert.deepEqual(delivered, expected);
};

const verifyFunction = async (name) => {
  const directory = path.join(root, `${name}.func`);
  const config = JSON.parse(await readFile(path.join(directory, ".vc-config.json"), "utf-8"));
  assert.equal(config.handler, `packages/focus-mcp/api/${name}.js`);
  const handler = await stat(path.join(directory, config.handler));
  assert.ok(handler.isFile());

  if (name !== "openai-challenge") {
    const assets = [...filenames, "provenance.json", "format-worker.js"];
    await Promise.all(assets.map((asset) => verifyAsset(directory, asset)));
  }
};

await Promise.all(["mcp", "readyz", "openai-challenge"].map(verifyFunction));

const explorer = path.resolve("packages/focus-explorer/dist");
const deployedExplorer = path.resolve(".vercel/output/static/explorer");
const paths = await readdir(explorer, { recursive: true, withFileTypes: true });

assert.ok(paths.some((entry) => entry.isFile() && entry.name === "index.html"));

await Promise.all(
  paths
    .filter((entry) => entry.isFile())
    .map(async (entry) => {
      const source = path.join(entry.parentPath, entry.name);
      const deployed = path.join(deployedExplorer, path.relative(explorer, source));
      const [delivered, expected] = await Promise.all([readFile(deployed), readFile(source)]);

      assert.deepEqual(delivered, expected, `Explorer asset differs: ${entry.name}`);
    }),
);
