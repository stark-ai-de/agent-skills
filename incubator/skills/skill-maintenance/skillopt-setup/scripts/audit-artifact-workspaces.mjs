import fs from "node:fs";
import path from "node:path";
import { readJson, rel } from "./audit-artifact-files.mjs";
import { discoverRunSummaries, statDir } from "./audit-artifact-inventory.mjs";
import { auditManifest } from "./audit-artifact-manifests.mjs";

const workSkillDirs = function workSkillDirs(root, requestedSkill) {
  const base = path.join(root, ".agents/skillopt-work");

  if (!fs.existsSync(base)) {
    return [];
  }

  if (requestedSkill) {
    const dir = path.join(base, requestedSkill);

    return fs.existsSync(dir) ? [dir] : [];
  }

  return fs
    .readdirSync(base, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("_"))
    .map((entry) => path.join(base, entry.name))
    .toSorted();
};

const finiteNumber = function finiteNumber(value) {
  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const score = function score(value) {
  return value === null || value === undefined ? null : Number(value);
};

const runSummary = function runSummary(root, file, data) {
  return {
    path: rel(root, file),
    run_profile: data.config?.run_profile || null,
    total_steps: finiteNumber(data.total_steps),
    total_accepts: finiteNumber(data.total_accepts),
    total_rejects: finiteNumber(data.total_rejects),
    total_skips: finiteNumber(data.total_skips),
    baseline_test_hard: score(data.baseline_test_hard),
    test_hard: score(data.test_hard),
    test_delta_hard: finiteNumber(data.test_delta_hard ?? data.final_test_delta_hard),
  };
};

const collectRunSummaries = function collectRunSummaries(root, skillDir) {
  const discovery = discoverRunSummaries(path.join(skillDir, "outputs"));
  let regressing = 0;
  const items = [];

  for (const file of discovery.files) {
    const data = readJson(file);

    if (!data) {
      continue;
    }

    const item = runSummary(root, file, data);

    if (item.test_delta_hard < 0) {
      regressing += 1;
    }

    items.push(item);
  }

  return {
    count: items.length,
    regressing_runs: regressing,
    samples: items.slice(0, 20),
    truncated: items.length > 20,
    discovery: {
      status: discovery.scan_limit_reached ? "incomplete" : "complete",
      layout: discovery.layout,
      entries_scanned: discovery.entries_scanned,
      run_directories_scanned: discovery.run_directories_scanned,
      scan_limit_reached: discovery.scan_limit_reached,
    },
  };
};

export const classifyWorkspaces = function classifyWorkspaces(root, requestedSkill) {
  return workSkillDirs(root, requestedSkill).map((skillDir) => {
    const skill = path.basename(skillDir);
    const manifestPath = path.join(skillDir, "adapter-manifest.json");

    return {
      skill,
      path: rel(root, skillDir),
      configs: statDir(path.join(skillDir, "configs"), 0, 2),
      data: statDir(path.join(skillDir, "data"), 0, 3),
      outputs: statDir(path.join(skillDir, "outputs"), 0, 3),
      manifest: fs.existsSync(manifestPath)
        ? auditManifest(root, manifestPath, skill)
        : null,
      run_summaries: collectRunSummaries(root, skillDir),
      move_action: "do_not_move_raw_workspace",
    };
  });
};

export const topLevelCandidates = function topLevelCandidates(root) {
  const base = path.join(root, ".agents/skillopt-work");

  if (!fs.existsSync(base)) {
    return [];
  }

  const candidates = [];

  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:mjs|js|md|py|yaml|yml|json)$/iu.test(entry.name)) {
      continue;
    }

    candidates.push({
      path: rel(root, path.join(base, entry.name)),
      classification: "manual_review_only",
      move_action: "promote only after sanitizing into tracked skill source with validation",
    });
  }

  return candidates;
};
