import { execFileSync, spawnSync } from "node:child_process";
import { lstatSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { findRegressions } from "@servrox/code-quality/baseline";

import { readBaseline } from "./baseline.mjs";
import { assertConsumerContract, readConsumerContract } from "./contract.mjs";
import { locateFindings } from "./diagnostics.mjs";
import { collectReport } from "./report.mjs";
import { sourceRoots } from "./scope.mjs";
import { listLintSourceFiles, selectSourceFiles } from "./selection.mjs";

const git = (args) => execFileSync("git", args, { encoding: "utf-8" });

const changedPaths = (base) => {
  const revision = git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]).trim();

  const tracked = git([
    "diff",
    "--name-only",
    "-z",
    "--no-renames",
    "--diff-filter=ACMT",
    revision,
    "--",
    ...sourceRoots,
  ]);

  const untracked = git(["ls-files", "-z", "--others", "--exclude-standard", "--", ...sourceRoots]);

  return new Set(`${tracked}${untracked}`.split("\0").filter(Boolean));
};

const checkFormat = (files) => {
  const binary = fileURLToPath(new URL("../bin/oxfmt", import.meta.resolve("oxfmt")));

  const result = spawnSync(
    "node",
    [
      binary,
      "--config",
      "oxfmt.config.mjs",
      "--ignore-path",
      ".oxfmtignore",
      "--check",
      "--",
      ...files,
    ],
    { stdio: "inherit" },
  );

  if (result.error) {
    throw result.error;
  }

  return result.status === 0;
};

const checkChanged = () => {
  const args = process.argv.slice(2);

  const { values } = parseArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    options: { base: { type: "string", default: "HEAD" } },
  });

  assertConsumerContract(readConsumerContract());

  const changed = changedPaths(values.base);

  const files = listLintSourceFiles().filter(
    (file) => changed.has(file) && lstatSync(file, { throwIfNoEntry: false })?.isFile(),
  );

  if (files.length === 0) {
    console.log("No changed maintained source files.");

    return;
  }

  const report = collectReport(selectSourceFiles(files));
  const regressions = findRegressions(report.findings, readBaseline());

  for (const diagnostic of locateFindings(regressions, report)) {
    console.error(diagnostic);
  }

  const formatted = checkFormat(files);
  console.log(
    `Shared quality: ${files.length} changed source files, ${regressions.length} lint regressions.`,
  );
  process.exitCode = Number(!formatted || regressions.length > 0);
};

try {
  checkChanged();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
