import { rawArgument } from "../lib/cli-arguments.mjs";
import { rootArgument } from "../lib/plugin-cli-arguments.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { comparePosixPaths } from "../lib/projection-tree.mjs";
import { createStandaloneArchive, STANDALONE_TARGET } from "../lib/projection-archives.mjs";
import { loadValidatedBundle } from "../lib/bundle-contract.mjs";

const parseArgs = function parseArgs(argv) {
  return { root: rootArgument(argv), output: rawArgument(argv, "--output", STANDALONE_TARGET) };
};

try {
  const { root, output } = parseArgs(process.argv.slice(2));
  const bundle = loadValidatedBundle(root);
  const outputRoot = path.resolve(root, output);
  fs.mkdirSync(outputRoot, { recursive: true, mode: 0o755 });
  const checksums = [];

  for (const entry of bundle.skills) {
    const result = createStandaloneArchive({
      root,
      entry,
      output: path.join(outputRoot, `${entry.name}.zip`),
    });

    checksums.push(`${result.sha256}  ${entry.name}.zip`);
  }

  checksums.sort(comparePosixPaths);
  const checksumPath = path.join(outputRoot, "SHA256SUMS");
  const temporary = `${checksumPath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, `${checksums.join("\n")}\n`, { mode: 0o644 });
  fs.renameSync(temporary, checksumPath);
  console.log(`Packaged ${bundle.skills.length} standalone skill archive(s) in ${outputRoot}`);
  console.log(`Checksums: ${checksumPath}`);
} catch (error) {
  console.error(`Standalone skill packaging failed: ${error.message}`);
  process.exitCode = 1;
}
