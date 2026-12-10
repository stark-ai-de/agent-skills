import { rootArgument, pathArgument } from "../lib/plugin-cli-arguments.mjs";
import path from "node:path";
import process from "node:process";

import { createDirectoryArchive } from "../lib/projection-archives.mjs";
import { PORTABLE_TARGET } from "../lib/plugin-projections.mjs";
import { validatePortableProjection } from "../lib/projection-portable-validation.mjs";
import { pluginIdentity } from "../lib/release-descriptor.mjs";

const parseArgs = function parseArgs(argv) {
  const root = rootArgument(argv);
  const identity = pluginIdentity(root);

  return {
    root,
    output: pathArgument(argv, "--output", () =>
      path.join(root, "dist", "agent-plugins", `${identity.name}-${identity.version}.zip`),
    ),
  };
};

try {
  const { root, output } = parseArgs(process.argv.slice(2));
  const validation = validatePortableProjection({ root, target: PORTABLE_TARGET });

  if (validation.errors.length > 0) {
    throw new Error(validation.errors.join("\n"));
  }

  const sourceRoot = path.join(root, PORTABLE_TARGET);

  const result = createDirectoryArchive({
    sourceRoot,
    output,
    archiveRoot: "",
  });

  console.log(`Packaged portable Agent Plugin: ${result.output}`);
  console.log(`SHA-256: ${result.sha256}`);
  console.log(`Bytes: ${result.bytes}`);
} catch (error) {
  console.error(`Portable Agent Plugin packaging failed: ${error.message}`);
  process.exitCode = 1;
}
