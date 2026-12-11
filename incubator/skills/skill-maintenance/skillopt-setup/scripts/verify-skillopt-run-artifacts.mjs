#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { readOptions } from "./skillopt-cli-options.mjs";
import { relative, runConfiguration } from "./run-artifact-config.mjs";
import { artifactChecklist, artifactMessages } from "./run-artifact-checklist.mjs";
import { webuiStatus } from "./run-artifact-webui.mjs";

const usage = `Usage: node verify-skillopt-run-artifacts.mjs --skill <skill> --run <run-dir> [options]

Options:
  --terminal
  --compact
  --webui-check
  --json
  --help`;

const flags = new Map([
  ["--json", ["json", true]],
  ["--terminal", ["terminal", true]],
  ["--compact", ["terminal", true]],
  ["--webui-check", ["webuiCheck", true]],
]);

const values = new Map([
  ["--skill", "skill"],
  ["--run", "run"],
]);

const parseArgs = function parseArgs(argv) {
  const args = { json: false, terminal: false, webuiCheck: false };

  readOptions(args, argv, { flags, values, usage });

  for (const name of ["skill", "run"]) {
    if (!args[name]) {
      console.error(`--${name} is required`);
      process.exit(2);
    }
  }

  return args;
};

const runProofStatus = function runProofStatus(blockers, warnings) {
  if (blockers.length) {
    return "blocked";
  }

  return warnings.length ? "partial" : "passed";
};

export const verifyRunArtifacts = function verifyRunArtifacts({
  root = process.cwd(),
  skill,
  run,
  webuiCheck = false,
}) {
  const runDir = path.resolve(root, run);
  const configuration = runConfiguration(root, skill, runDir);
  const { configPath } = configuration;
  const artifacts = artifactChecklist({ root, runDir }, configuration);
  const { blockers, warnings } = artifactMessages(artifacts, root, runDir, configPath);
  const evalOnlyStatus = fs.existsSync(path.join(runDir, "eval-only.log")) ? "present" : "not_run";
  const proofStatus = runProofStatus(blockers, warnings);
  const webui = webuiStatus(root, webuiCheck);

  return {
    ok: blockers.length === 0,
    proofStatus,
    proof_status: proofStatus,
    proofBlockers: blockers,
    proof_blockers: blockers,
    warnings,
    skill,
    run: relative(root, runDir),
    config: configPath ? relative(root, configPath) : null,
    artifactChecklist: artifacts,
    artifact_checklist: artifacts,
    evalOnlyStatus,
    eval_only_status: evalOnlyStatus,
    webuiStatus: webui,
    webui_status: webui,
  };
};

export const formatTerminalReport = function formatTerminalReport(result) {
  const lines = [
    `SkillOpt artifact verification: ${result.skill}`,
    `Run: ${result.run}`,
    `Proof status: ${result.proofStatus}`,
  ];

  if (result.proofBlockers.length) {
    lines.push(`Proof blockers: ${result.proofBlockers.join("; ")}`);
  }

  if (result.warnings.length) {
    lines.push(`Warnings: ${result.warnings.join("; ")}`);
  }

  lines.push(
    `Artifacts: ${result.artifactChecklist
      .map((item) => `${item.name}=${item.exists ? "present" : "missing"}`)
      .join(", ")}`,
    `Eval-only status: ${result.evalOnlyStatus}`,
    `WebUI status: ${result.webuiStatus.status} (${result.webuiStatus.detail})`,
  );

  return lines.join("\n");
};

const main = function main() {
  const args = parseArgs(process.argv.slice(2));

  const result = verifyRunArtifacts({
    skill: args.skill,
    run: args.run,
    webuiCheck: args.webuiCheck,
  });

  console.log(args.json ? JSON.stringify(result, null, 2) : formatTerminalReport(result));
  process.exit(result.ok ? 0 : 1);
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
