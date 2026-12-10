#!/usr/bin/env node
import { skillOptCommit as readRecordedSkillOptCommit } from "./run-metadata.mjs";
import { readJson } from "./file-inputs.mjs";
import { redactLocalOutput as redact } from "./diagnostic-redaction.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { verifyRunArtifacts } from "./verify-skillopt-run-artifacts.mjs";

import { fail, parseSummaryArgs } from "./run-summary-arguments.mjs";
import { countItems, readText } from "./run-summary-files.mjs";
import { relative } from "./run-artifact-config.mjs";

import {
  resolveExecutionMode,
  summarizeBackends,
  summarizeDefaults,
  summarizeModelPins,
  summarizeParity,
} from "./run-summary-config.mjs";

import {
  formatDuration,
  formatMetric,
  renderRunSummary,
  runMetrics,
} from "./run-summary-markdown.mjs";

const root = process.cwd();

const readManifest = function readManifest(skill) {
  const candidates = [
    path.join(root, ".agents/skillopt-work", skill, "adapter-manifest.json"),
    path.join(root, ".agents/skillopt-work/adapter-manifest.json"),
  ];

  for (const file of candidates) {
    const data = readJson(file, null);

    if (data) {
      return {
        path: path.relative(root, file).replaceAll("\\", "/"),
        data,
      };
    }
  }

  return { path: null, data: null };
};

const codexVersion = function codexVersion() {
  const result = spawnSync("codex", ["--version"], {
    cwd: root,
    encoding: "utf-8",
    timeout: 30_000,
  });

  return result.status === 0
    ? redact((result.stdout || result.stderr || "").trim())
    : "not used or unavailable";
};

const findSkill = function findSkill(skill) {
  for (const base of [path.join(root, "skills"), path.join(root, "incubator/skills")]) {
    if (!fs.existsSync(base)) {
      continue;
    }

    for (const category of fs.readdirSync(base)) {
      const file = path.join(base, category, skill, "SKILL.md");

      if (fs.existsSync(file)) {
        return path.relative(root, file).replaceAll("\\", "/");
      }
    }
  }

  return null;
};

const args = parseSummaryArgs(process.argv.slice(2));
const runDir = path.resolve(root, args.run);

if (!fs.existsSync(runDir)) {
  fail(`Run path does not exist: ${path.relative(root, runDir)}`);
}

const runName = path.basename(runDir);
const workDir = path.join(root, ".agents/skillopt-work", args.skill);
const manifest = readManifest(args.skill);
const summaryJson = readJson(path.join(runDir, "summary.json"), null);

const initialSkillHash = readText(
  path.join(workDir, "initial/initial-skill.sha256"),
  "not available",
).trim();

const bestSkill = path.join(runDir, "best_skill.md");
const history = readJson(path.join(runDir, "history.json"), null);
const configJson = readJson(path.join(runDir, "config.json"), null);
const resolvedConfig = summaryJson?.config || configJson || {};

const configYamlPath =
  configJson?.config_path ||
  [
    "agent-skills.hybrid-codex-target.yaml",
    "agent-skills.native-provider.yaml",
    "agent-skills.codex-cli-all.yaml",
  ]
    .map((file) => path.join(workDir, "configs", file))
    .find((file) => fs.existsSync(file));

const configYaml = configYamlPath ? readText(configYamlPath) : "";

const executionMode = resolveExecutionMode(resolvedConfig, configYaml);
const { targetBackend, judgeBackend, optimizerBackend } = summarizeBackends(
  resolvedConfig,
  configYaml,
  executionMode,
);

const { runProfile, officialParityStatus, officialParityGaps, upstreamBehaviorBypassed } =
  summarizeParity(manifest, resolvedConfig, configYaml, executionMode);

const modelPins = summarizeModelPins(resolvedConfig, configYaml);
const configDefaults = summarizeDefaults(resolvedConfig, configYaml, executionMode);

const verification = verifyRunArtifacts({ root, skill: args.skill, run: runDir });
const artifactStatus = verification.artifactChecklist;

const recordedSkillOptCommit =
  readRecordedSkillOptCommit(
    path.join(root, ".agents/tools/SkillOpt"),
    path.join(root, ".agents/tools/SkillOpt.commit"),
  ) ?? "not recorded";

const dataDir = path.join(workDir, "data");

const counts = {
  train: countItems(path.join(dataDir, "train/items.json")),
  val: countItems(path.join(dataDir, "val/items.json")),
  test: countItems(path.join(dataDir, "test/items.json")),
  activation_negative: countItems(path.join(workDir, "activation/negative-cases.json")),
};

const rows = ["train", "val", "test"].map((split) => {
  const splitResult = [history?.results?.[split], history?.[split]].find(Boolean) ?? {};

  return `| ${split} | ${splitResult.hard_score ?? "..."} | ${splitResult.soft_score ?? "..."} | ${splitResult.notes ?? "not recorded"} |`;
});

const targetSkillCandidates = [
  path.join(root, "skills", "*", args.skill, "SKILL.md"),
  path.join(root, "incubator/skills", "*", args.skill, "SKILL.md"),
];

const targetSkillPath =
  findSkill(args.skill) ||
  targetSkillCandidates.map((file) => file.replaceAll("\\", "/")).join(" or ");

const trainingLog = path.join(runDir, "training.log");

const metrics = runMetrics(summaryJson);

const markdown = renderRunSummary({
  args,
  recordedSkillOptCommit,
  targetSkillPath,
  initialSkillHash,
  bestSkill,
  executionMode,
  runProfile,
  officialParityStatus,
  verification,
  optimizerBackend,
  targetBackend,
  judgeBackend,
  codexVersion,
  configYamlPath,
  root,
  manifest,
  officialParityGaps,
  upstreamBehaviorBypassed,
  modelPins,
  configDefaults,
  counts,
  metrics,
  trainingLog,
  artifactStatus,
  rows,
});

let outputPath = null;

if (args.write) {
  outputPath = path.join(
    root,
    "skill-evals",
    args.skill,
    "runs",
    `${args.date}-skillopt-${runName}.md`,
  );
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, markdown, "utf-8");
}

const result = {
  ok: true,
  summary_path: outputPath ? path.relative(root, outputPath).replaceAll("\\", "/") : null,
  execution_mode: executionMode,
  optimizer_backend: optimizerBackend,
  target_backend: targetBackend,
  judge_backend: judgeBackend,
  run_profile: runProfile,
  official_parity_status: officialParityStatus,
  proof_status: verification.proofStatus,
  proof_blockers: verification.proofBlockers,
  official_parity_gaps: officialParityGaps,
  upstream_behavior_bypassed: upstreamBehaviorBypassed,
  model_pins: modelPins,
  config_defaults: configDefaults,
  artifact_status: artifactStatus,
  artifact_checklist: artifactStatus,
  eval_only_status: verification.evalOnlyStatus,
  webui_status: verification.webuiStatus,
  counts,
  metrics,
};

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else if (args.terminal) {
  console.log(`SkillOpt result: ${args.skill}`);
  console.log(`Run: ${relative(root, runDir)}`);
  console.log(
    `Mode: ${executionMode}; optimizer: ${optimizerBackend}; target: ${targetBackend}; judge: ${judgeBackend || "heuristic"}`,
  );
  console.log(`Run profile: ${runProfile}; official-parity status: ${officialParityStatus}`);
  console.log(`Proof status: ${verification.proofStatus}`);

  if (verification.proofBlockers.length) {
    console.log(`Proof blockers: ${verification.proofBlockers.join("; ")}`);
  }

  if (officialParityGaps.length) {
    console.log(`Official-parity gaps: ${officialParityGaps.join("; ")}`);
  }

  if (upstreamBehaviorBypassed.length) {
    console.log(`Upstream behavior bypassed: ${upstreamBehaviorBypassed.join("; ")}`);
  }

  console.log(
    `Model pins: optimizer=${modelPins.optimizer}; target=${modelPins.target}; judge=${modelPins.codex_cli_judge_model}; reflection=${modelPins.codex_cli_reflection_model}`,
  );

  if (configDefaults.scale_down_reason) {
    console.log(`Scale-down reason: ${configDefaults.scale_down_reason}`);
  }

  console.log(
    `Dataset: train ${counts.train}, val ${counts.val}, test ${counts.test}, activation-only negative ${counts.activation_negative}`,
  );
  console.log(
    `Selection hard: ${formatMetric(metrics.baseline_selection_hard)} -> ${formatMetric(metrics.best_selection_hard)}`,
  );
  console.log(
    `Test hard: ${formatMetric(metrics.baseline_test_hard)} -> ${formatMetric(metrics.test_hard)} (delta ${formatMetric(metrics.test_delta_hard)})`,
  );
  console.log(
    `Steps: ${metrics.total_steps}; accepted ${metrics.total_accepts}, rejected ${metrics.total_rejects}, skipped ${metrics.total_skips}; best step ${metrics.best_step}`,
  );
  console.log(`Wall time: ${formatDuration(metrics.total_wall_time_s)}`);
  console.log(
    `Expected artifacts: ${artifactStatus.map((artifact) => `${artifact.name}=${artifact.exists ? "present" : "missing"}`).join(", ")}`,
  );
  console.log(`Eval-only status: ${verification.evalOnlyStatus}`);
  console.log(
    `WebUI status: ${verification.webuiStatus.status} (${verification.webuiStatus.detail})`,
  );
  console.log(
    `Best skill: ${relative(root, bestSkill)}${fs.existsSync(bestSkill) ? "" : " (missing)"}`,
  );
  console.log(
    `Training log: ${relative(root, trainingLog)}${fs.existsSync(trainingLog) ? "" : " (missing)"}`,
  );
} else if (outputPath) {
  console.log(`Wrote ${path.relative(root, outputPath).replaceAll("\\", "/")}`);
} else {
  console.log(markdown);
}
