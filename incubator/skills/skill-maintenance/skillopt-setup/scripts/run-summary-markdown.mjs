import path from "node:path";
import { relative } from "./run-artifact-config.mjs";
import { sha256File } from "./run-summary-files.mjs";

export const formatMetric = function formatMetric(value) {
  return Number.isFinite(value) ? value.toFixed(4) : String(value);
};

export const formatDuration = function formatDuration(seconds) {
  if (!Number.isFinite(seconds) && seconds !== Infinity && seconds !== -Infinity) {
    return String(seconds);
  }

  if (seconds < 60) {
    return `${Math.round(seconds)}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);

  return `${minutes}m ${rest}s`;
};

const notes = function notes(items, fallback) {
  return items.length ? items.join("; ") : fallback;
};

const runHeader = function runHeader({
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
}) {
  return `# SkillOpt Run Summary: ${args.skill}

Date: ${args.date}
SkillOpt commit: ${recordedSkillOptCommit}
Target skill path: ${targetSkillPath}
Initial skill hash: ${initialSkillHash}
Best skill hash: ${sha256File(bestSkill)}
Execution mode: ${executionMode}
Run profile: ${runProfile}
Official-parity status: ${officialParityStatus}
Proof status: ${verification.proofStatus}
Optimizer backend: ${optimizerBackend}
Target backend: ${targetBackend}
Judge backend: ${judgeBackend || "heuristic"}
Codex CLI version: ${targetBackend === "codex_exec" || judgeBackend === "codex_cli" ? codexVersion() : "not used"}
Config: ${configYamlPath ? path.relative(root, configYamlPath).replaceAll("\\", "/") : "not recorded"}
Adapter manifest: ${manifest.path || "not recorded"}

## Official-Parity Checklist

- Status: ${officialParityStatus}
- Proof status: ${verification.proofStatus}
- Proof blockers: ${notes(verification.proofBlockers, "none")}
- Gaps: ${notes(officialParityGaps, "none recorded")}
- Upstream behavior bypassed: ${notes(upstreamBehaviorBypassed, "none recorded")}
- Model pins: optimizer=${modelPins.optimizer}; target=${modelPins.target}; judge=${modelPins.codex_cli_judge_model}; reflection=${modelPins.codex_cli_reflection_model}
- Config defaults: epochs=${configDefaults.num_epochs}, batch=${configDefaults.batch_size}, workers=${configDefaults.workers}, lr=${configDefaults.learning_rate}, min_lr=${configDefaults.min_learning_rate}, scheduler=${configDefaults.lr_scheduler}, slow_update=${configDefaults.use_slow_update}, meta_skill=${configDefaults.use_meta_skill}
- Scale-down reason: ${configDefaults.scale_down_reason || "none"}

`;
};

const runResults = function runResults({
  bestSkill,
  verification,
  root,
  counts,
  metrics,
  trainingLog,
  artifactStatus,
  rows,
}) {
  return `## Dataset

- Train cases: ${counts.train}
- Validation cases: ${counts.val}
- Test cases: ${counts.test}
- Excluded activation-only negative cases: ${counts.activation_negative}

## Result Snapshot

- Selection hard: ${formatMetric(metrics.baseline_selection_hard)} -> ${formatMetric(metrics.best_selection_hard)}
- Test hard: ${formatMetric(metrics.baseline_test_hard)} -> ${formatMetric(metrics.test_hard)} (delta ${formatMetric(metrics.test_delta_hard)})
- Steps: ${metrics.total_steps}; accepted ${metrics.total_accepts}, rejected ${metrics.total_rejects}, skipped ${metrics.total_skips}
- Best step: ${metrics.best_step}
- Wall time: ${formatDuration(metrics.total_wall_time_s)}
- Training log: ${relative(root, trainingLog)}
- Best skill: ${relative(root, bestSkill)}
- Eval-only status: ${verification.evalOnlyStatus}
- WebUI status: ${verification.webuiStatus.status} (${verification.webuiStatus.detail})

## Expected Local Artifacts

${artifactStatus.map((artifact) => `- ${artifact.name}: ${artifact.exists ? "present" : "missing"} (${artifact.path})`).join("\n")}

## Results

| Split | Hard score | Soft score | Notes |
| --- | ---: | ---: | --- |
${rows.join("\n")}

`;
};

const reviewNotes = `## Accepted candidate?

Status: Proposed

## Human review notes

- Pending maintainer review.

## Adoption changes

- Preserved frontmatter: not reviewed
- Changed body sections: not reviewed
- Public skill version bumped: not applicable

## Validation

\`\`\`bash
npm run validate
npm run list:incubator
\`\`\`

Result: not run for this summary

## Redaction statement

Raw trajectories, provider credentials, Codex auth tokens, private paths, and local workspace files were not committed.
`;

export const renderRunSummary = function renderRunSummary(summary) {
  return runHeader(summary) + runResults(summary) + reviewNotes;
};

const metricNames = [
  "baseline_selection_hard",
  "best_selection_hard",
  "baseline_test_hard",
  "test_hard",
  "test_delta_hard",
  "total_steps",
  "total_accepts",
  "total_rejects",
  "total_skips",
  "best_step",
  "total_wall_time_s",
];

export const runMetrics = function runMetrics(summaryJson) {
  return Object.fromEntries(
    metricNames.map((name) => [name, summaryJson?.[name] ?? "not recorded"]),
  );
};
