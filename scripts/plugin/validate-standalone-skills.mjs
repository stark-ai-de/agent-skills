import { lstatIfPresent } from "../lib/source-walk.mjs";
import { inspectStandaloneOutput } from "../lib/standalone-artifacts.mjs";
import { rootArgument, pathArgument } from "../lib/plugin-cli-arguments.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { unzipSync } from "fflate";

import { hashBytes, loadValidatedBundle } from "../lib/bundle-contract.mjs";
import {
  comparePosixPaths,
  listTrackedSourceFiles,
  STANDALONE_TARGET,
} from "../lib/plugin-projections.mjs";

function parseArgs(argv) {
  const root = rootArgument(argv);
  return { root, output: pathArgument(argv, "--output", () => path.join(root, STANDALONE_TARGET)) };
}

function validateArchive(archivePath, entry, root) {
  const archive = unzipSync(fs.readFileSync(archivePath));
  const names = Object.keys(archive).sort(comparePosixPaths);
  const errors = [];
  const prefix = `${entry.name}/`;
  if (names.length === 0 || names.some((name) => !name.startsWith(prefix))) {
    errors.push(`${entry.name}.zip must contain exactly one ${entry.name}/ root`);
  }
  if (
    names.some((name) => name === `${entry.name}/plugin.json` || name.includes(".codex-plugin/"))
  ) {
    errors.push(`${entry.name}.zip contains a plugin-level manifest`);
  }

  const sourceRoot = path.join(root, entry.source);
  const expected = new Map(
    listTrackedSourceFiles(root, sourceRoot, entry.source)
      .filter((file) => !file.relative.includes("__pycache__") && !/\.py[cod]$/.test(file.relative))
      .map((file) => [`${entry.name}/${file.relative}`, fs.readFileSync(file.absolute)]),
  );
  assert.equal(
    names.length,
    expected.size,
    `${entry.name}.zip entry count differs from canonical source`,
  );
  for (const [name, bytes] of expected) {
    if (!archive[name] || hashBytes(archive[name]) !== hashBytes(bytes)) {
      errors.push(`${entry.name}.zip changed canonical file ${name}`);
    }
  }
  return errors;
}

try {
  const { root, output } = parseArgs(process.argv.slice(2));
  const bundle = loadValidatedBundle(root);
  const errors = [];
  const checksums = [];
  const { stat: outputStat, errors: outputErrors } = inspectStandaloneOutput(
    root,
    output,
    bundle.skills,
  );
  errors.push(...outputErrors);
  if (outputStat?.isDirectory()) {
    for (const entry of bundle.skills) {
      const archivePath = path.join(output, `${entry.name}.zip`);
      const archiveStat = lstatIfPresent(archivePath);
      if (!archiveStat) {
        errors.push(`missing ${path.relative(root, archivePath)}`);
        continue;
      }
      if (!archiveStat.isFile() || archiveStat.isSymbolicLink()) {
        errors.push(
          `standalone archive must be a regular file: ${path.relative(root, archivePath)}`,
        );
        continue;
      }
      errors.push(...validateArchive(archivePath, entry, root));
      checksums.push(`${hashBytes(fs.readFileSync(archivePath))}  ${entry.name}.zip`);
    }
  } else {
    for (const entry of bundle.skills) {
      errors.push(`missing ${path.relative(root, path.join(output, `${entry.name}.zip`))}`);
    }
  }
  const checksumPath = path.join(output, "SHA256SUMS");
  let checksumStat = null;
  if (outputStat?.isDirectory()) {
    try {
      checksumStat = fs.lstatSync(checksumPath);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
  if (!checksumStat) {
    errors.push(`missing ${path.relative(root, checksumPath)}`);
  } else if (!checksumStat.isFile() || checksumStat.isSymbolicLink()) {
    errors.push(`standalone checksum file must be regular: ${path.relative(root, checksumPath)}`);
  } else {
    const actualChecksums = fs
      .readFileSync(checksumPath, "utf8")
      .trim()
      .split(/\r?\n/)
      .sort(comparePosixPaths);
    if (JSON.stringify(actualChecksums) !== JSON.stringify(checksums.sort(comparePosixPaths))) {
      errors.push("SHA256SUMS does not match the standalone archives");
    }
  }
  if (errors.length > 0) {
    console.error("Standalone skill validation errors:");
    for (const error of [...new Set(errors)]) console.error(`- ${error}`);
    process.exitCode = 1;
  } else {
    console.log(`Validated ${bundle.skills.length} standalone skill archive(s).`);
  }
} catch (error) {
  console.error(`Standalone skill validation failed: ${error.message}`);
  process.exitCode = 1;
}
