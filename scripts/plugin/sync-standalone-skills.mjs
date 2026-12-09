import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

import { comparePosixPaths } from "../lib/projection-tree.mjs";
import { lstatOrNull } from "../lib/projection-paths.mjs";
import {
  createStandaloneArchive,
  inspectStandaloneOutput,
  STANDALONE_TARGET,
} from "../lib/projection-archives.mjs";
import { loadValidatedBundle } from "../lib/bundle-contract.mjs";

const writeStderr = function writeStderr(lines) {
  fs.writeSync(process.stderr.fd, `${lines.join("\n")}\n`);
};

const parseArgs = function parseArgs(argv) {
  const rootIndex = argv.indexOf("--root");
  const outputIndex = argv.indexOf("--output");

  return {
    check: argv.includes("--check"),
    root: rootIndex === -1 ? process.cwd() : path.resolve(argv[rootIndex + 1]),
    output:
      outputIndex === -1
        ? path.join(
            rootIndex === -1 ? process.cwd() : path.resolve(argv[rootIndex + 1]),
            STANDALONE_TARGET,
          )
        : path.resolve(argv[outputIndex + 1]),
  };
};

const digest = function digest(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
};

const checkArchive = (root, expectedPath, generated, drift) => {
  const expectedStat = fs.existsSync(expectedPath) ? fs.lstatSync(expectedPath) : null;

  if ((!expectedStat?.isFile() || expectedStat.isSymbolicLink())) {
    drift.push(`missing ${path.relative(root, expectedPath)}`);
  } else if (digest(expectedPath) !== generated.sha256) {
    drift.push(`changed ${path.relative(root, expectedPath)}`);
  }
};

const checkChecksums = (checksumPath, checksums, drift) => {
  const checksumStat = lstatOrNull(checksumPath);

  if (!checksumStat) {
    drift.push("missing SHA256SUMS");
  } else if (!checksumStat.isFile() || checksumStat.isSymbolicLink()) {
    drift.push("SHA256SUMS must be a regular file");
  } else if (fs.readFileSync(checksumPath, "utf-8").trim() !== checksums.join("\n")) {
    drift.push("changed SHA256SUMS");
  }
};

const replaceDirectory = function replaceDirectory(stage, target) {
  const existing = lstatOrNull(target);

  if (existing?.isSymbolicLink()) {
    throw new Error(`standalone output must not be a symlink: ${target}`);
  }

  if (existing && !existing.isDirectory()) {
    throw new Error(`standalone output must be a directory: ${target}`);
  }

  if (!existing) {
    fs.renameSync(stage, target);

    return;
  }

  const backup = path.join(
    path.dirname(target),
    `.${path.basename(target)}.previous-${crypto.randomUUID()}`,
  );

  fs.renameSync(target, backup);

  try {
    fs.renameSync(stage, target);
  } catch (error) {
    fs.renameSync(backup, target);
    throw error;
  }

  fs.rmSync(backup, { recursive: true, force: true });
};

try {
  const { check, root, output } = parseArgs(process.argv.slice(2));
  const bundle = loadValidatedBundle(root);
  const drift = [];
  const checksums = [];

  const expectedNames = new Set([
    ...bundle.skills.map((entry) => `${entry.name}.zip`),
    "SHA256SUMS",
  ]);

  const outputStat = lstatOrNull(output);

  if (check) {
    drift.push(...inspectStandaloneOutput({ root, output, outputStat, expectedNames }));
  }

  if (!check) {
    fs.mkdirSync(path.dirname(output), { recursive: true, mode: 0o755 });
  }

  let stage = fs.mkdtempSync(
    check
      ? path.join(os.tmpdir(), "standalone-check-")
      : path.join(path.dirname(output), `.${path.basename(output)}.stage-`),
  );

  const stageArchive = (entry) => {
    const expectedPath = path.join(output, `${entry.name}.zip`);

    const generated = createStandaloneArchive({
      root,
      entry,
      output: path.join(stage, `${entry.name}.zip`),
    });

    if (check) {
      checkArchive(root, expectedPath, generated, drift);
    }

    return `${generated.sha256}  ${entry.name}.zip`;
  };

  try {
    for (const entry of bundle.skills) {
      checksums.push(stageArchive(entry));
    }

    checksums.sort(comparePosixPaths);
    const checksumPath = path.join(output, "SHA256SUMS");

    if (check) {
      checkChecksums(checksumPath, checksums, drift);
    } else {
      fs.writeFileSync(path.join(stage, "SHA256SUMS"), `${checksums.join("\n")}\n`, {
        mode: 0o644,
      });
      fs.chmodSync(path.join(stage, "SHA256SUMS"), 0o644);
      replaceDirectory(stage, output);
      stage = null;
    }
  } finally {
    if (stage) {
      fs.rmSync(stage, { recursive: true, force: true });
    }
  }

  if (drift.length > 0) {
    writeStderr(["Standalone projection drift:", ...drift.map((item) => `- ${item}`)]);
    process.exitCode = 1;
  } else {
    console.log(
      `${check ? "Standalone projections are up to date" : "Synchronized standalone projections"}: ${output}`,
    );
  }
} catch (error) {
  writeStderr([`Standalone skill sync failed: ${error.message}`]);
  process.exitCode = 1;
}
