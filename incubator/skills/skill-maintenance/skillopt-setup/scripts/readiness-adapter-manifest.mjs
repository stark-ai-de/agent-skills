import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { isPrimitiveString } from "./readiness-fixture-paths.mjs";

const refresh = "production setup must refresh it before training.";

export const sha256 = function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
};

export const parseTemplateSpec = function parseTemplateSpec(spec) {
  if (isPrimitiveString(spec)) {
    return { source: spec, replacements: {} };
  }

  if (!spec || typeof spec !== "object" || Array.isArray(spec)) {
    return { source: null, replacements: {} };
  }

  return { source: spec.source, replacements: spec.replacements || {} };
};

const installedTemplateWarning = function installedTemplateWarning(root, relative, sourceSpec) {
  const file = path.join(root, relative);

  if (!fs.existsSync(file)) {
    return `Adapter installed file is missing: ${relative}`;
  }

  const { source: sourceRelative, replacements } = parseTemplateSpec(sourceSpec);

  if (!sourceRelative || !isPrimitiveString(sourceRelative)) {
    return `Adapter manifest has no tracked source for installed file: ${relative}`;
  }

  const source = path.join(root, sourceRelative);

  if (!fs.existsSync(source)) {
    return `Adapter tracked source template is missing: ${sourceRelative}`;
  }

  let expectedText = fs.readFileSync(source, "utf-8");

  for (const [from, to] of Object.entries(replacements)) {
    expectedText = expectedText.replaceAll(from, String(to));
  }

  if (sha256(fs.readFileSync(file)) !== sha256(expectedText)) {
    return `Adapter installed file differs from the current tracked template: ${relative}`;
  }

  return null;
};

const templateHashWarnings = function templateHashWarnings(root, manifest) {
  const sources = manifest.template_sources || manifest.templateSources;

  if (!sources || typeof sources !== "object" || Array.isArray(sources)) {
    return [`Adapter manifest predates current-template freshness tracking; ${refresh}`];
  }

  const warnings = [];

  for (const [relative, sourceSpec] of Object.entries(sources)) {
    const warning = installedTemplateWarning(root, relative, sourceSpec);

    if (warning) {
      warnings.push(warning);
    }
  }

  return warnings;
};

const identityWarnings = function identityWarnings(manifest, actual, expected) {
  const warnings = [];

  if (!manifest.target_specific) {
    warnings.push(`Adapter manifest is legacy/global rather than target-specific; ${refresh}`);
  }

  for (const [key, label] of [["target", "target"], ["mode", "mode"], ["runProfile", "run profile"]]) {
    if (!actual[key]) {
      warnings.push(`Adapter manifest is missing ${label} identity; ${refresh}`);
      continue;
    }

    if (actual[key] !== expected[key]) {
      warnings.push(
        `Adapter manifest ${label} ${actual[key]} does not match requested ${label} ${expected[key]}; ${refresh}`,
      );
    }
  }

  return warnings;
};

export const readAdapterManifest = function readAdapterManifest(root, skillName) {
  const targetPath = skillName
    ? path.join(root, ".agents/skillopt-work", skillName, "adapter-manifest.json")
    : null;

  const legacyPath = path.join(root, ".agents/skillopt-work/adapter-manifest.json");
  const manifestPath = targetPath && fs.existsSync(targetPath) ? targetPath : legacyPath;

  if (!fs.existsSync(manifestPath)) {
    return { path: null, data: null, target_specific: false };
  }

  const result = {
    path: path.relative(root, manifestPath).replaceAll("\\", "/"),
    data: null,
    target_specific: targetPath === manifestPath,
  };

  try {
    result.data = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  } catch {
    return result;
  }

  return result;
};

const manifestStatus = function manifestStatus(root, manifest, warnings) {
  const registryStatus = manifest.registry_patch?.status || manifest.registryPatch?.status;

  if (registryStatus !== "ready") {
    warnings.push(
      `Local SkillOpt registry/config patch status is ${registryStatus || "unknown"}; rerun adapter preparation and inspect the manifest if it still fails.`,
    );
  }

  warnings.push(...templateHashWarnings(root, manifest));

  if (registryStatus !== "ready") {
    return "review_required";
  }

  return warnings.length ? "refresh_required" : "matched";
};

export const adapterManifestCompatibility = function adapterManifestCompatibility(
  root,
  adapterManifest,
  expected,
) {
  const manifest = adapterManifest.data;

  if (!manifest) {
    return {
      status: "missing",
      targetMatches: false,
      modeMatches: false,
      runProfileMatches: false,
      warnings: [
        "Adapter manifest is missing; production setup must create target-specific config before training.",
      ],
    };
  }

  const actual = {
    target: [manifest.target_skill, manifest.proof_target, manifest.proofTarget].find(Boolean) ?? null,
    mode: [manifest.mode, manifest.selected_mode].find(Boolean) ?? null,
    runProfile: [manifest.runProfile, manifest.run_profile].find(Boolean) ?? null,
  };

  const warnings = identityWarnings(adapterManifest, actual, expected);
  const status = manifestStatus(root, manifest, warnings);

  return {
    status,
    ...actual,
    targetMatches: actual.target === expected.target,
    modeMatches: actual.mode === expected.mode,
    runProfileMatches: actual.runProfile === expected.runProfile,
    warnings,
  };
};
