import { renderSourceText } from "./source-rendering.mjs";
import fs from "node:fs";
import path from "node:path";
import { isPrimitiveString } from "./readiness-fixture-paths.mjs";
import { parseTemplateSpec, sha256 } from "./readiness-adapter-manifest.mjs";

const knownTemplateMap = new Map([
  [
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/adapter.py",
    "assets/agent-skills-benchmark/adapter.py.template",
  ],
  [
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/dataloader.py",
    "assets/agent-skills-benchmark/dataloader.py.template",
  ],
  [
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/rollout.py",
    "assets/agent-skills-benchmark/rollout.py.template",
  ],
  [
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/evaluator.py",
    "assets/agent-skills-benchmark/evaluator.py.template",
  ],
  [
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/codex_cli_reflector.py",
    "assets/agent-skills-benchmark/codex_cli_reflector.py.template",
  ],
  [
    ".agents/tools/SkillOpt/configs/agent_skills/native-provider.yaml",
    "assets/agent-skills-benchmark/config.native-provider.yaml",
  ],
  [
    ".agents/tools/SkillOpt/configs/agent_skills/hybrid-codex-target.yaml",
    "assets/agent-skills-benchmark/config.hybrid-codex-target.yaml",
  ],
  [
    ".agents/tools/SkillOpt/configs/agent_skills/codex-cli-all.yaml",
    "assets/agent-skills-benchmark/config.codex-cli-all.yaml",
  ],
]);

export const compareKnownTemplates = function compareKnownTemplates(root, skillRoot) {
  const checks = [];

  for (const [installedRel, sourceRel] of knownTemplateMap.entries()) {
    const installed = path.join(root, installedRel);
    const source = path.join(skillRoot, sourceRel);

    if (!fs.existsSync(installed) || !fs.existsSync(source)) {
      continue;
    }

    checks.push({
      installed: installedRel,
      source: sourceRel,
      status:
        sha256(fs.readFileSync(installed)) === sha256(fs.readFileSync(source))
          ? "matched"
          : "differs_from_tracked_template",
    });
  }

  return checks;
};

const renderExpectedSource = function renderExpectedSource(root, spec) {
  const { source: sourceRel, replacements } = parseTemplateSpec(spec);

  if (!isPrimitiveString(sourceRel) || !sourceRel) {
    return { reason: "missing_source" };
  }

  const source = path.join(root, sourceRel);

  if (!fs.existsSync(source)) {
    return { reason: "source_file_missing" };
  }

  const text = renderSourceText(fs.readFileSync(source, "utf-8"), { replacements });

  return { hash: sha256(text) };
};

const templateWarning = function templateWarning(root, installedRel, sourceSpec) {
  const installed = path.join(root, installedRel);

  if (!fs.existsSync(installed)) {
    return `installed file is missing: ${installedRel}`;
  }

  const expected = renderExpectedSource(root, sourceSpec);

  if (expected.reason) {
    return `tracked source unavailable for ${installedRel}: ${expected.reason}`;
  }

  return sha256(fs.readFileSync(installed)) === expected.hash
    ? null
    : `installed file differs from tracked source: ${installedRel}`;
};

const templateWarnings = function templateWarnings(root, sources) {
  if (!sources || Object.getPrototypeOf(sources) !== Object.prototype) {
    return ["template freshness metadata is missing"];
  }

  const warnings = [];

  for (const [installedRel, sourceSpec] of Object.entries(sources)) {
    const warning = templateWarning(root, installedRel, sourceSpec);

    if (warning) {
      warnings.push(warning);
    }
  }

  return warnings;
};

const identityWarnings = function identityWarnings(
  { target, mode, runProfile, registryStatus },
  expectedSkill,
) {
  const warnings = [];

  if (expectedSkill && target !== expectedSkill) {
    warnings.push(`target identity is ${target || "missing"}, expected ${expectedSkill}`);
  }

  for (const [value, label] of [
    [target, "target"],
    [mode, "mode"],
    [runProfile, "run profile"],
  ]) {
    if (!value) {
      warnings.push(`${label} identity is missing`);
    }
  }

  if (registryStatus !== "ready") {
    warnings.push(`registry/config patch status is ${registryStatus || "unknown"}`);
  }

  return warnings;
};

const readManifest = function readManifest(file) {
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf-8"));

    if (!data) {
      return null;
    }

    const target = [data.target_skill, data.proof_target, data.proofTarget].find(Boolean) ?? null;
    const mode = [data.mode, data.selected_mode].find(Boolean) ?? null;
    const runProfile = [data.runProfile, data.run_profile].find(Boolean) ?? null;

    return {
      target,
      mode,
      runProfile,
      data,
      sources: data.template_sources || data.templateSources,
    };
  } catch {
    return null;
  }
};

const manifestStatus = function manifestStatus(refreshWarnings, targetSpecific) {
  if (refreshWarnings.length) {
    return "refresh_required";
  }

  return targetSpecific ? "matched" : "legacy_compatibility_copy";
};

export const auditManifest = function auditManifest(
  root,
  manifestPath,
  expectedSkill,
  options = {},
) {
  const data = readManifest(manifestPath);
  const targetSpecific = options.targetSpecific !== false;
  const relativePath = path.relative(root, manifestPath).replaceAll("\\", "/") || ".";

  if (!data) {
    return {
      path: relativePath,
      status: "invalid",
      target_specific: targetSpecific,
      warnings: ["manifest JSON could not be parsed"],
    };
  }

  const { target, mode, runProfile, data: manifest, sources } = data;

  const registryStatus =
    [manifest.registry_patch?.status, manifest.registryPatch?.status].find(Boolean) ?? null;

  const refreshWarnings = [
    ...identityWarnings({ target, mode, runProfile, registryStatus }, expectedSkill),
    ...templateWarnings(root, sources),
  ];

  const warnings = targetSpecific
    ? refreshWarnings
    : [
        "manifest is legacy/global compatibility copy; target-specific manifest is authoritative",
        ...refreshWarnings,
      ];

  return {
    path: relativePath,
    status: manifestStatus(refreshWarnings, targetSpecific),
    target_specific: targetSpecific,
    target,
    mode,
    run_profile: runProfile,
    registry_patch_status: registryStatus,
    warnings,
  };
};
