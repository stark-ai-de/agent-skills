import assert from "node:assert/strict";
import { constants } from "node:fs";
import { copyFile, readFile, stat } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(".vercel/output/functions/api");
const service = path.resolve("packages/focus-mcp");
const retained = JSON.parse(await readFile(path.join(service, "resources/retained.json"), "utf8"));
const filenames = Object.keys(retained).map(
  (uri) => `reader-${path.basename(new URL(uri).pathname)}`,
);

for (const name of ["mcp", "readyz", "openai-challenge"]) {
  const directory = path.join(root, `${name}.func`);
  const config = JSON.parse(await readFile(path.join(directory, ".vc-config.json"), "utf8"));
  assert.equal(config.handler, `packages/focus-mcp/api/${name}.js`);
  assert.ok((await stat(path.join(directory, config.handler))).isFile());
  if (name === "openai-challenge") continue;

  for (const asset of [...filenames, "provenance.json", "format-worker.js"]) {
    const source = path.join(service, "dist", asset);
    const relative = `packages/focus-mcp/dist/${asset}`;
    const destination = path.join(directory, relative);

    // The native builder can leave includeFiles as mappings until deployment.
    try {
      await copyFile(source, destination, constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    assert.deepEqual(await readFile(destination), await readFile(source));
  }
}
