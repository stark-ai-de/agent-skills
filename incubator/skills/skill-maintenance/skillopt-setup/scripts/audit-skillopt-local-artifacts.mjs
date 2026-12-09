#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

import { listFiles, statDir } from "./audit-artifact-inventory.mjs";
import { readOptions } from "./skillopt-cli-options.mjs";

import { auditManifest, compareKnownTemplates } from "./audit-artifact-manifests.mjs";
import { sha256 } from "./readiness-adapter-manifest.mjs";

import { rel } from "./audit-artifact-files.mjs";
import { classifyWorkspaces, topLevelCandidates } from "./audit-artifact-workspaces.mjs";

import { printHuman } from "./audit-artifact-terminal.mjs";

const skillRoot = path.resolve(import.meta.dirname, "..");
const defaultRoot = process.cwd();

const usage = `Usage: node audit-skillopt-local-artifacts.mjs [options]

Options:
  --skill <skill>
  --root <repo-root>
  --json
  --help`;

const flags = new Map([["--json", ["json", true]]]);
const values = new Map([["--root", "root"], ["--skill", "skill"]]);

const parseArgs = function parseArgs(argv) {
  const args = { root: defaultRoot, skill: null, json: false };

  readOptions(args, argv, { flags, values, usage });

  return { ...args, root: path.resolve(args.root || ""), skill: args.skill || null };
};

const displayPath = function displayPath(root, file) {
  if (!file) {
    return null;
  }

  const relative = rel(root, file);

  return relative.startsWith("..") ? "[loaded skill package]" : relative;
};

const sha256File = function sha256File(file) {
  return sha256(fs.readFileSync(file));
};

const compareDirectories = function compareDirectories(left, right) {
  if (!fs.existsSync(left)) {
    return { status: "missing_installed_copy" };
  }

  const leftFiles = new Set(listFiles(left));
  const rightFiles = new Set(listFiles(right));
  const missing = [...rightFiles].filter((file) => !leftFiles.has(file));
  const extra = [...leftFiles].filter((file) => !rightFiles.has(file));

  const changed = [...leftFiles]
    .filter((file) => rightFiles.has(file))
    .filter(
      (file) =>
        sha256File(path.join(left, file)) !==
        sha256File(path.join(right, file)),
    );

  return {
    status:
      missing.length || extra.length || changed.length ? "differs" : "matched",
    installed_files: leftFiles.size,
    tracked_files: rightFiles.size,
    missing_from_installed: missing.slice(0, 25),
    extra_in_installed: extra.slice(0, 25),
    changed: changed.slice(0, 25),
    truncated: missing.length > 25 || extra.length > 25 || changed.length > 25,
  };
};

const manifestRequiresRefresh = function manifestRequiresRefresh(manifest) {
  return (
    manifest.status !== "matched" &&
    manifest.status !== "legacy_compatibility_copy"
  );
};

const auditRecommendations = function auditRecommendations(templateChecks, manifests, workspaces) {
  const templateDrift = templateChecks.some((check) => check.status !== "matched");
  const staleManifests = manifests.some(manifestRequiresRefresh);
  const regressingRuns = workspaces.some((workspace) => workspace.run_summaries.regressing_runs > 0);

  const incompleteSummaryScans = workspaces.some(
    (workspace) => workspace.run_summaries.discovery.status !== "complete",
  );

  const recommendations = [
    "Do not move local SkillOpt clones, virtualenvs, installed skill copies, raw data splits, or run outputs into tracked skill files.",
    "Promote only sanitized, reusable behavior as tracked scripts, references, templates, or eval cases, then cover it in validate-skillopt-setup.mjs.",
    "Use summarize-skillopt-run.mjs for public run evidence; keep raw histories and transcripts under ignored .agents.",
  ];

  if (templateDrift) {
    recommendations.push(
      "Refresh the local adapter with setup-skillopt-local.mjs before training; installed SkillOpt files differ from tracked templates.",
    );
  }

  if (staleManifests) {
    recommendations.push(
      "Rerun production setup with reuse/refresh so target adapter manifests include current identity and template freshness metadata.",
    );
  }

  if (regressingRuns) {
    recommendations.push(
      "Block best_skill.md adoption for runs with negative held-out test hard-score delta.",
    );
  }

  if (incompleteSummaryScans) {
    recommendations.push(
      "One or more output directories exceeded bounded summary-discovery limits; inspect or prune those ignored workspaces before relying on the run inventory.",
    );
  }

  return recommendations;
};

const classifyArtifacts = function classifyArtifacts(root, agentsDir) {
  const skillOptPath = path.join(agentsDir, "tools/SkillOpt");
  const installedSkillCopy = path.join(agentsDir, "skills/skillopt-setup");
  const readinessDir = path.join(agentsDir, "skillopt-work/_readiness");
  const workDir = path.join(agentsDir, "skillopt-work");

  return [
    {
      path: ".agents/tools/SkillOpt",
      exists: fs.existsSync(skillOptPath),
      classification: "local_tooling_do_not_move",
      move_action:
        "reuse or refresh with setup-skillopt-local.mjs; never commit clone, .git, or .venv",
      stats: statDir(skillOptPath, 0, 2),
      template_checks: compareKnownTemplates(root, skillRoot),
    },
    {
      path: ".agents/skills/skillopt-setup",
      exists: fs.existsSync(installedSkillCopy),
      classification: "installed_skill_copy_compare_only",
      move_action:
        "tracked incubator skill is source of truth; reinstall installed copy after tracked changes",
      diff: compareDirectories(installedSkillCopy, skillRoot),
    },
    {
      path: ".agents/skillopt-work",
      exists: fs.existsSync(workDir),
      classification: "generated_workspace_do_not_move",
      move_action:
        "move only curated summaries under skill-evals/<skill>/runs and sanitized docs/scripts/evals",
      stats: statDir(workDir, 0, 3),
    },
    {
      path: ".agents/skillopt-work/_readiness",
      exists: fs.existsSync(readinessDir),
      classification: "ignored_diagnostics_do_not_publish",
      move_action: "use probe status only; do not publish diagnostic contents",
      stats: statDir(readinessDir, 0, 1),
    },
  ];
};

const buildAudit = function buildAudit(args) {
  const root = path.resolve(args.root);
  const agentsDir = path.join(root, ".agents");
  const workDir = path.join(agentsDir, "skillopt-work");
  const classifications = classifyArtifacts(root, agentsDir);

  const workspaceManifest = path.join(workDir, "adapter-manifest.json");
  const manifests = [];

  if (fs.existsSync(workspaceManifest)) {
    manifests.push(
      auditManifest(root, workspaceManifest, args.skill, {
        targetSpecific: false,
      }),
    );
  }

  const workspaces = classifyWorkspaces(root, args.skill);

  for (const workspace of workspaces) {
    if (workspace.manifest) {
      manifests.push(workspace.manifest);
    }
  }

  const recommendations = auditRecommendations(classifications[0].template_checks, manifests, workspaces);

  return {
    schema_version: 1,
    target_skill: args.skill,
    agents_present: fs.existsSync(agentsDir),
    loaded_skill_package: displayPath(root, skillRoot),
    classifications,
    workspaces,
    manifests,
    manual_review_candidates: topLevelCandidates(root),
    public_safe_moves: [
      "sanitized scripts under incubator/skills/skill-maintenance/skillopt-setup/scripts",
      "concise operational references under incubator/skills/skill-maintenance/skillopt-setup/references",
      "adapter/config templates under incubator/skills/skill-maintenance/skillopt-setup/assets",
      "SkillOpt eval cases and curated run summaries under skill-evals/<skill>",
    ],
    blocked_moves: [
      ".agents/tools/SkillOpt",
      ".agents/tools/SkillOpt/.venv",
      ".agents/tools/SkillOpt/.git",
      ".agents/skills",
      ".agents/skillopt-work/*/data",
      ".agents/skillopt-work/*/outputs",
      ".agents/skillopt-work/_readiness",
      "raw histories, transcripts, prompts, auth diagnostics, and temporary best_skill.md files",
    ],
    recommendations,
  };
};

const args = parseArgs(process.argv.slice(2));
const report = buildAudit(args);

if (args.json) {
  console.log(JSON.stringify(report, null, 2));
} else {
  printHuman(report);
}
