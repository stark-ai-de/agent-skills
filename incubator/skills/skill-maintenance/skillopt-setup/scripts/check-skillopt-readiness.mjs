#!/usr/bin/env node
import { skillOptCommit as recordedSkillOptCommit } from "./run-metadata.mjs";
import { resolveSkillFrom } from "./file-inputs.mjs";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { duplicateExpectedIds, evalCaseCounts, expectedCases } from "./readiness-eval-sources.mjs";
import { configProfile } from "./readiness-config-profile.mjs";
import { configSchemaCheck } from "./readiness-config-schema.mjs";
import {
  adapterManifestCompatibility,
  readAdapterManifest,
} from "./readiness-adapter-manifest.mjs";
import {
  codexExecutionIsolationReadiness,
  visualArtifactReadiness,
} from "./readiness-execution.mjs";
import { actualSkillOptCommit, liveAdapterPatchCheck } from "./readiness-live-patches.mjs";
import { EXPLORATORY_MIN, benchmarkQuality, estimateSplitCounts } from "./readiness-benchmark.mjs";
import { freshnessSplitBlockers, runnableSplitBlockers } from "./readiness-split-blockers.mjs";
import { inspectSplitItems } from "./readiness-split-membership.mjs";
import { createReadinessPlatform, supportsPython } from "./readiness-platform.mjs";
import { initialSkillBlockers, parseFrontmatter } from "./readiness-file-inputs.mjs";

import { parseReadinessArgs } from "./readiness-arguments.mjs";

import {
  activeSplitDir,
  generatedSplitCounts,
  generatedSplitCountsFromConfig,
} from "./readiness-split-paths.mjs";
import { readJsonArray, readJsonArrayInfo, splitCountsInDir } from "./readiness-split-counts.mjs";

import {
  officialParityReport,
  requiredModelPinNames,
  semanticJudgeReadiness,
} from "./readiness-official-parity.mjs";

import { providerPresence, providerReadiness } from "./readiness-provider.mjs";
import { artifactExpectations } from "./run-artifact-checklist.mjs";

import { codexPermissionCapability } from "./readiness-codex-capability.mjs";

const root = process.cwd();

const { commandResult, commandExists, detectDrawioCli, resolveUvCommand, redact } =
  createReadinessPlatform(root);

const resolveSkill = (skill) => resolveSkillFrom(root, skill);
const skillRoot = path.resolve(import.meta.dirname, "..");

const generatedDataFreshness = function generatedDataFreshness(skillPath, skillName, configInfo) {
  if (![skillPath, skillName].every(Boolean)) {
    return {
      status: "blocked",
      variant: null,
      blockers: ["target skill is unresolved"],
    };
  }

  const splitDir = activeSplitDir(root, skillName, configInfo);
  const splitInfo = splitCountsInDir(root, splitDir);

  const expectedTextOnly =
    path.resolve(splitDir) ===
      path.resolve(root, ".agents/skillopt-work", skillName, "data-text-only") ||
    configInfo.values.visual_eval_policy === "text-only";

  const blockers = freshnessSplitBlockers(splitInfo);

  const { expected, expectedActivation } = expectedCases(root, skillName, expectedTextOnly);

  const duplicateSourceIds = duplicateExpectedIds([...expected, ...expectedActivation]);

  if (duplicateSourceIds.length) {
    blockers.push(
      `eval sources contain duplicate case IDs: ${duplicateSourceIds.slice(0, 5).join(", ")}`,
    );
  }

  const generated = ["train", "val", "test"].flatMap((name) =>
    readJsonArray(path.join(splitDir, name, "items.json")),
  );

  blockers.push(...inspectSplitItems(generated, expected, "active split"));

  const activationPath = path.join(
    root,
    ".agents/skillopt-work",
    skillName,
    "activation/negative-cases.json",
  );

  const activationInfo = readJsonArrayInfo(activationPath);

  if (!activationInfo.exists) {
    blockers.push("activation negative-cases.json is missing");
  } else if (!activationInfo.valid) {
    blockers.push("activation negative-cases.json is not a JSON array");
  }

  const activationBlockers = inspectSplitItems(
    activationInfo.items,
    expectedActivation,
    "activation split",
  );
  blockers.push(...activationBlockers, ...initialSkillBlockers(root, skillName, skillPath));

  return {
    status: blockers.length ? "refresh_required" : "matched",
    variant: expectedTextOnly ? "text-only" : "full",
    path: splitInfo.path,
    expected_positive_cases: expected.length,
    generated_positive_cases: generated.length,
    expected_activation_negative_cases: expectedActivation.length,
    generated_activation_negative_cases: activationInfo.items.length,
    blockers: [...new Set(blockers)],
  };
};

const codexCliAllUnsupportedProviderFeatures = function codexCliAllUnsupportedProviderFeatures(
  args,
  configInfo,
) {
  if (args.mode !== "codex-cli-all") {
    return [];
  }

  return [
    [
      configInfo.values.optimizer_use_slow_update,
      "codex-cli-all cannot enable optimizer.use_slow_update; slow update uses provider-backed chat_optimizer",
    ],
    [
      configInfo.values.optimizer_use_meta_skill,
      "codex-cli-all cannot enable optimizer.use_meta_skill; meta skill uses provider-backed chat_optimizer",
    ],
  ].flatMap(([value, message]) =>
    String(value || "")
      .trim()
      .toLowerCase() === "true"
      ? [message]
      : [],
  );
};

const pythonStatus = function pythonStatus(args) {
  const uvCommand = resolveUvCommand();
  const uvVersion = uvCommand ? commandResult(uvCommand, ["--version"]).stdout : null;
  const local = commandResult(args.python, ["--version"]);
  const localVersion = (local.stdout || local.stderr).trim();
  const localCompatible = supportsPython(localVersion);

  const preference_required = args.pythonManager === "auto" && !uvCommand && localCompatible;

  return {
    preference: args.pythonManager,
    uv: {
      installed: Boolean(uvCommand),
      command: uvCommand,
      version: uvVersion || null,
    },
    local: {
      command: args.python,
      available: local.ok,
      version: localVersion || null,
      compatible: localCompatible,
    },
    preference_required,
  };
};

const runCodexProbe = function runCodexProbe() {
  const script = path.join(skillRoot, "scripts/probe-codex-cli.mjs");

  const result = spawnSync(process.execPath, [script, "--json"], {
    cwd: root,
    encoding: "utf-8",
    timeout: 300_000,
  });

  if (result.status !== 0) {
    return {
      ok: false,
      error: redact(result.stderr || result.stdout || "Codex probe failed"),
    };
  }

  try {
    return JSON.parse(result.stdout);
  } catch {
    return { ok: false, error: "Codex probe returned non-JSON output" };
  }
};

const readExistingCodexProbe = function readExistingCodexProbe() {
  const readinessDir = path.join(root, ".agents/skillopt-work/_readiness");
  const finalPath = path.join(readinessDir, "codex-probe-final.txt");
  const diagnosticPath = path.join(readinessDir, "codex-probe-output.txt");

  if (!fs.existsSync(finalPath) || !fs.existsSync(diagnosticPath)) {
    return null;
  }

  const final = fs.readFileSync(finalPath, "utf-8").trim();
  const diagnostic = fs.readFileSync(diagnosticPath, "utf-8");
  const ok = final === "CODEX_READY" && /^status:\s*0\s*$/mu.test(diagnostic);

  return {
    ok,
    cached: true,
    final_path: path.relative(root, finalPath).replaceAll("\\", "/"),
    diagnostic_path: path.relative(root, diagnosticPath).replaceAll("\\", "/"),
    error: ok ? null : "Existing Codex probe diagnostics are missing CODEX_READY or status 0",
  };
};

const args = parseReadinessArgs(process.argv.slice(2));
const missing = [];
const warnings = [];

const repoRootOk =
  fs.existsSync(path.join(root, "package.json")) && fs.existsSync(path.join(root, "AGENTS.md"));

if (!repoRootOk) {
  missing.push("repo root");
}

const gitignore = fs.existsSync(path.join(root, ".gitignore"))
  ? fs.readFileSync(path.join(root, ".gitignore"), "utf-8")
  : "";

if (!gitignore.split(/\r?\n/u).some((line) => line.trim() === ".agents/")) {
  missing.push(".agents ignore rule");
}

const skillPath = resolveSkill(args.skill);
let skillName = args.skill || null;
let skillMaturity = "unspecified";
let frontmatterOk = false;

if (skillPath) {
  const rel = path.relative(root, skillPath).replaceAll("\\", "/");
  skillMaturity = rel.startsWith("skills/") ? "promoted" : "incubator";
  skillName = path.basename(path.dirname(skillPath));
  const text = fs.readFileSync(skillPath, "utf-8");
  frontmatterOk = Boolean(parseFrontmatter(text)?.name);

  if (!frontmatterOk) {
    missing.push("parseable skill frontmatter");
  }
} else {
  missing.push("target skill");
}

const evalDir = skillName ? path.join(root, "skill-evals", skillName) : null;

let datasetCounts = {
  eval_positive: 0,
  eval_negative: 0,
  eval_total: 0,
  estimated_split: { train: 0, val: 0, test: 0 },
  generated: { train: 0, val: 0, test: 0, activation_negative: 0 },
};

if (!evalDir || !fs.existsSync(evalDir)) {
  missing.push("skill eval proof");
} else {
  const evalCounts = evalCaseCounts(evalDir);
  datasetCounts = {
    eval_positive: evalCounts.positive,
    eval_negative: evalCounts.negative,
    eval_total: evalCounts.total,
    positive_with_deterministic_assertions: evalCounts.positive_with_deterministic_assertions,
    positive_with_visual_assertions: evalCounts.positive_with_visual_assertions,
    positive_with_fixtures: evalCounts.positive_with_fixtures,
    positive_with_expected_artifacts: evalCounts.positive_with_expected_artifacts,
    estimated_split: estimateSplitCounts(evalCounts.positive),
    generated: generatedSplitCounts(root, skillName),
  };

  if (evalCounts.positive < EXPLORATORY_MIN.positive) {
    warnings.push(
      `Only ${evalCounts.positive} positive eval case(s) found; treat optimization as exploratory.`,
    );
  }

  const split =
    datasetCounts.generated.train + datasetCounts.generated.val + datasetCounts.generated.test
      ? datasetCounts.generated
      : datasetCounts.estimated_split;

  if (split.val < EXPLORATORY_MIN.val || split.test < EXPLORATORY_MIN.test) {
    warnings.push(
      `Small validation/test split; val=${split.val}, test=${split.test}. Treat optimization as exploratory.`,
    );
  }
}

const python = pythonStatus(args);

if (args.pythonManager === "uv" && !python.uv.installed) {
  missing.push("uv");
} else if (args.pythonManager === "local" && !python.local.compatible) {
  missing.push("Python 3.10+");
} else if (!python.uv.installed && !python.local.compatible) {
  missing.push("uv or Python 3.10+");
}

if (python.preference_required) {
  warnings.push("uv is not installed; ask whether to install uv or explicitly use local Python.");
}

if (!commandResult("git", ["--version"]).ok) {
  missing.push("Git");
}

if (!commandResult("node", ["--version"]).ok) {
  missing.push("Node.js");
}

if (!commandResult("pnpm", ["--version"]).ok && !commandResult("npm", ["--version"]).ok) {
  missing.push("npm or pnpm");
}

const skillOptPath = path.join(root, ".agents/tools/SkillOpt");
const skillOptClone = fs.existsSync(skillOptPath);
const skillOptVenv = fs.existsSync(path.join(skillOptPath, ".venv"));
const commitPath = path.join(root, ".agents/tools/SkillOpt.commit");

if (!skillOptClone) {
  missing.push("SkillOpt clone");
}

if (skillOptClone && !skillOptVenv) {
  missing.push("SkillOpt virtualenv");
}

const credentials = providerPresence();
const configInfo = configProfile(skillName, args.mode, { root, skillRoot });
const configSchema = configSchemaCheck(skillName, args.mode, {
  root,
  skillRoot,
  commandResult,
  resolveUvCommand,
});
const provider = providerReadiness(args, configInfo, { skillRoot, commandResult, commandExists });
const providerOk = provider.configured;

if (provider.endpoint_probes.some((probe) => probe.status === "not_run")) {
  warnings.push(
    "OpenAI-compatible endpoint chat preflight was not run; use strict training readiness before handoff.",
  );
}

if (args.mode === "native-provider" && !providerOk) {
  missing.push(...provider.blockers);
}

if (args.mode === "hybrid-codex-target" && !providerOk && !args.setupOnly) {
  missing.push(...provider.blockers);
}

datasetCounts.generated_active = generatedSplitCountsFromConfig(root, skillName, configInfo);

const quality = benchmarkQuality(datasetCounts);
const semanticJudge = semanticJudgeReadiness(args, configInfo);
const codexCliAllProviderFeatureBlockers = codexCliAllUnsupportedProviderFeatures(args, configInfo);

if (codexCliAllProviderFeatureBlockers.length) {
  missing.push(...codexCliAllProviderFeatureBlockers);
  warnings.push(
    "codex-cli-all is the provider-free exploratory path; keep slow update and meta skill disabled, or choose hybrid-codex-target/native-provider for provider-backed optimizer features.",
  );
}

const officialParity = officialParityReport(args, {
  providerOk,
  datasetCounts,
  configInfo,
  quality,
  schemaCheck: configSchema,
  semanticJudge,
});

if (officialParity.officialParityStatus === "exploratory") {
  warnings.push(
    "Run is classified as exploratory; detailed parity differences are listed in JSON output.",
  );
}

const codex = {
  required:
    args.mode.includes("codex") ||
    configInfo.values.target_backend === "codex_exec" ||
    configInfo.values.judge_backend === "codex_cli" ||
    configInfo.values.reflection_backend === "codex_cli",
  installed: false,
  probe: null,
};

if (codex.required) {
  codex.installed = commandExists("codex");

  if (!codex.installed) {
    missing.push("Codex CLI");
  } else if (args.codexProbe) {
    codex.probe = runCodexProbe();

    if (!codex.probe.ok) {
      missing.push("Codex CLI login probe");
    }
  } else {
    const existingProbe = readExistingCodexProbe();
    codex.probe = existingProbe;

    if (!existingProbe?.ok) {
      warnings.push(
        "Codex CLI login probe was not run; ask before running it because the probe writes ignored diagnostics under .agents/skillopt-work/_readiness.",
      );
    }

    if (args.strictTrainingReady && !codex.probe?.ok) {
      missing.push("Codex CLI login probe");
    }
  }
}

const adapterManifest = readAdapterManifest(root, skillName);

const adapterManifestCheck = adapterManifestCompatibility(root, adapterManifest, {
  target: skillName,
  mode: args.mode,
  runProfile: officialParity.runProfile,
});

warnings.push(...adapterManifestCheck.warnings);

const liveAdapterPatches = adapterManifest.data
  ? liveAdapterPatchCheck(skillOptPath, adapterManifest.data, {
      pythonCommand: args.python,
      commandResult,
    })
  : {
      status: "refresh_required",
      manifest_commit: null,
      live_commit: actualSkillOptCommit(skillOptPath, commandResult),
      files: [],
      blockers: ["target-specific adapter manifest is missing or invalid"],
    };

const datasetFreshness = generatedDataFreshness(skillPath, skillName, configInfo);
const codexIsolation = codexExecutionIsolationReadiness(
  datasetCounts,
  configInfo,
  codexPermissionCapability,
);
const visualArtifact = visualArtifactReadiness(
  datasetCounts,
  configInfo,
  codexIsolation,
  detectDrawioCli(),
);

warnings.push(...visualArtifact.warnings);

const configuredSplitBlockers =
  datasetCounts.generated_active?.configured && !datasetCounts.generated_active.exists
    ? [`configured split_dir is missing: ${datasetCounts.generated_active.configured_path}`]
    : [];

const dataFloorTrainingBlockers =
  officialParity.runProfile === "official-parity" && !quality.officialFloorMet
    ? quality.blockers.map((blocker) => `active dataset floor: ${blocker}`)
    : [];

const runnableDataBlockers = runnableSplitBlockers(datasetCounts, configInfo);

if (args.mode === "codex-cli-all") {
  if (adapterManifest.data) {
    const manifest = adapterManifest.data;

    if (!manifest.installed_files?.some((file) => file.endsWith("codex_cli_reflector.py"))) {
      missing.push("codex_cli reflection adapter");
    }

    if (!manifest.installed_files?.some((file) => file.endsWith("evaluator.py"))) {
      missing.push("Agent Skills evaluator adapter");
    }
  } else {
    missing.push("adapter manifest for codex-cli-all");
  }

  const reflectorPath = path.join(
    root,
    ".agents/tools/SkillOpt/skillopt/envs/agent_skills/codex_cli_reflector.py",
  );

  if (fs.existsSync(reflectorPath)) {
    const reflectorText = fs.readFileSync(reflectorPath, "utf-8");

    if (!reflectorText.includes("codex-cli local truncation")) {
      missing.push("provider-free codex_cli reflection adapter");
    }
  }

  const codexAllConfig = skillName
    ? path.join(root, ".agents/skillopt-work", skillName, "configs/agent-skills.codex-cli-all.yaml")
    : null;

  if (!codexAllConfig || !fs.existsSync(codexAllConfig)) {
    missing.push("codex-cli-all work config");
  } else {
    const configText = fs.readFileSync(codexAllConfig, "utf-8");

    if (!/^\s*judge_backend:\s*codex_cli\s*$/mu.test(configText)) {
      missing.push("codex_cli LLM judge config");
    }
  }
}

const safeToSetup =
  repoRootOk &&
  Boolean(skillPath) &&
  Boolean(evalDir && fs.existsSync(evalDir)) &&
  !missing.includes(".agents ignore rule");

const setupBlockers = [
  ...(repoRootOk ? [] : ["repo root"]),
  ...(skillPath ? [] : ["target skill"]),
  ...(!evalDir || !fs.existsSync(evalDir) ? ["skill eval proof"] : []),
  ...(missing.includes(".agents ignore rule") ? [".agents ignore rule"] : []),
];

const trainingBlockers = [
  ...missing,
  ...officialParity.proofBlockers,
  ...configuredSplitBlockers,
  ...dataFloorTrainingBlockers,
  ...runnableDataBlockers,
  ...datasetFreshness.blockers,
  ...liveAdapterPatches.blockers,
  ...codexIsolation.blockers,
  ...visualArtifact.blockers,
  ...(adapterManifestCheck.status === "matched"
    ? []
    : [
        adapterManifestCheck.status === "review_required"
          ? "adapter registry/config patch review required"
          : "adapter manifest/config refresh required",
      ]),
];

const uniqueTrainingBlockers = [...new Set(trainingBlockers)];

const finalProofBlockers =
  officialParity.runProfile === "official-parity"
    ? [...new Set([...officialParity.proofBlockers, ...uniqueTrainingBlockers])]
    : officialParity.proofBlockers;

const finalProofStatus =
  officialParity.runProfile === "official-parity" && finalProofBlockers.length
    ? "blocked"
    : officialParity.proofStatus;

const result = {
  ok: uniqueTrainingBlockers.length === 0,
  target_skill: skillName,
  mode: args.mode,
  requested_run_profile: officialParity.requestedRunProfile,
  run_profile: officialParity.runProfile,
  requestedRunProfile: officialParity.requestedRunProfile,
  runProfile: officialParity.runProfile,
  proofStatus: finalProofStatus,
  proofBlockers: finalProofBlockers,
  officialParityStatus:
    officialParity.runProfile === "official-parity" && finalProofStatus === "blocked"
      ? "blocked"
      : officialParity.officialParityStatus,
  officialParityGaps: officialParity.officialParityGaps,
  upstreamBehaviorBypassed: officialParity.upstreamBehaviorBypassed,
  maturity: skillMaturity,
  skill_path: skillPath ? path.relative(root, skillPath).replaceAll("\\", "/") : null,
  frontmatter_ok: frontmatterOk,
  skillopt: {
    clone: skillOptClone,
    virtualenv: skillOptVenv,
    commit: recordedSkillOptCommit(skillOptPath, commitPath),
  },
  python,
  datasetCounts,
  benchmarkQuality: quality,
  modelPins: configInfo.modelPins,
  configDefaults: configInfo.values,
  configSchemaCheck: configSchema,
  semanticJudgeReadiness: semanticJudge,
  datasetFreshness,
  liveAdapterPatchCheck: liveAdapterPatches,
  codexIsolationReadiness: codexIsolation,
  visualArtifactReadiness: visualArtifact,
  artifactExpectations: artifactExpectations(skillName, configInfo),
  officialParityChecklist: {
    providerCredentials: providerOk,
    datasetFloor: quality.officialFloorMet,
    datasetFreshness: datasetFreshness.status,
    liveAdapterPatches: liveAdapterPatches.status,
    codexIsolation: codexIsolation.status,
    semanticJudge: semanticJudge.status,
    configSchema: configSchema.status,
    validationGate: configInfo.values.evaluation_use_gate !== "false",
    testEvaluation: configInfo.values.evaluation_eval_test !== "false",
    slowUpdate: configInfo.values.optimizer_use_slow_update === "true",
    slowUpdateGateWithSelection:
      configInfo.values.optimizer_slow_update_gate_with_selection === "true",
    metaSkill: configInfo.values.optimizer_use_meta_skill === "true",
    skillAwareReflection: configInfo.values.optimizer_use_skill_aware_reflection === "true",
    cosineScheduler: configInfo.values.optimizer_lr_scheduler === "cosine",
    visualArtifactReadiness: visualArtifact.status,
    requiredModelPins: requiredModelPinNames(args.mode, configInfo).map((name) => ({
      name,
      status: configInfo.modelPins[name]?.status || "not_applicable",
    })),
  },
  configPath: configInfo.path,
  adapterManifest,
  adapterManifestCheck,
  providerReadiness: provider,
  credential_presence: credentials,
  codex,
  missing,
  warnings,
  setupReadiness: safeToSetup ? "ready" : "blocked",
  setupBlockers,
  trainingReadiness: uniqueTrainingBlockers.length === 0 ? "ready" : "blocked",
  trainingBlockers: uniqueTrainingBlockers,
  safe_to_setup: safeToSetup,
};

if (args.json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`SkillOpt readiness for ${result.target_skill || "<missing skill>"}`);
  console.log(`Mode: ${result.mode}`);
  console.log(`Run profile: ${result.run_profile}`);
  console.log(`Setup readiness: ${result.setupReadiness}`);
  console.log(`Training readiness: ${result.trainingReadiness}`);
  console.log(`Proof status: ${result.proofStatus}`);
  console.log(`Official-parity status: ${result.officialParityStatus}`);

  if (result.proofBlockers.length) {
    console.log(`Proof blockers: ${result.proofBlockers.join("; ")}`);
  }

  if (result.officialParityGaps.length) {
    if (result.mode === "codex-cli-all" || result.run_profile === "exploratory") {
      const bypassed = result.upstreamBehaviorBypassed.length
        ? ` Bypassed upstream provider-backed behavior: ${result.upstreamBehaviorBypassed.join(", ")}.`
        : "";

      console.log(
        `Expected exploratory differences: provider-free exploratory mode, not upstream-native official optimizer parity.${bypassed}`,
      );
    } else {
      console.log(`Official-parity gaps: ${result.officialParityGaps.join("; ")}`);
    }
  }

  console.log(`Config schema: ${result.configSchemaCheck.status}`);
  console.log(
    `Data floor: ${result.benchmarkQuality.officialFloorMet ? "official floor met" : "official floor not met"}; classification ${result.benchmarkQuality.classification}`,
  );

  const modelPinBlockers = Object.values(result.modelPins)
    .filter((pin) => pin.status === "env_missing")
    .map((pin) => pin.env)
    .filter(Boolean);

  if (modelPinBlockers.length) {
    console.log(`Missing model pin env: ${modelPinBlockers.join(", ")}`);
  }

  console.log(
    `Dataset: positive ${result.datasetCounts.eval_positive}, negative ${result.datasetCounts.eval_negative}, generated train ${result.datasetCounts.generated.train}, val ${result.datasetCounts.generated.val}, test ${result.datasetCounts.generated.test}`,
  );

  if (result.visualArtifactReadiness.visualAssertionCases > 0) {
    console.log(`Visual artifact readiness: ${result.visualArtifactReadiness.status}`);
  }

  if (result.adapterManifestCheck.status !== "matched") {
    console.log(`Adapter manifest: ${result.adapterManifestCheck.status}`);
  }

  if (missing.length) {
    console.log(`Missing: ${missing.join(", ")}`);
  }

  if (warnings.length) {
    console.log(`Warnings: ${warnings.join("; ")}`);
  }

  if (
    result.mode !== "codex-cli-all" &&
    result.proofBlockers.some((blocker) =>
      blocker.includes("provider-backed optimizer credentials"),
    )
  ) {
    console.log(
      "Provider-free alternative: choose codex-cli-all for exploratory setup through Codex CLI login.",
    );
  }

  console.log(`Safe to setup: ${result.safe_to_setup ? "yes" : "no"}`);
}

if (args.strictTrainingReady && result.trainingReadiness !== "ready") {
  process.exitCode = 1;
} else {
  process.exitCode = result.safe_to_setup ? 0 : 1;
}
