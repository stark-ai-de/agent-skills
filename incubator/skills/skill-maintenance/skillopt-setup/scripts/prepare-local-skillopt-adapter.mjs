#!/usr/bin/env node
import { skillOptCommit as recordedSkillOptCommit, defaultRunName } from "./run-metadata.mjs";
import { walk } from "./file-inputs.mjs";
import fs from "node:fs";
import path from "node:path";
import { readOptions, resolveRunProfile, validateOption } from "./skillopt-cli-options.mjs";
import { SAFE_MODEL_ENV_PLACEHOLDERS } from "./readiness-python-patch-probe.mjs";
import { findCodexExec } from "./readiness-file-inputs.mjs";
import { generatedSplitStats } from "./readiness-split-counts.mjs";
import { createReadinessPlatform } from "./readiness-platform.mjs";
import { sha256 } from "./readiness-adapter-manifest.mjs";
import { extractYamlLeafValue } from "./readiness-config-values.mjs";
import { selectVisualPolicy } from "./setup-visual-policy.mjs";

import { CODEX_CLI_BYPASSES } from "./readiness-official-parity.mjs";

const root = process.cwd();
const { detectDrawioCli } = createReadinessPlatform(root, { redactPaths: false });
const skillRoot = path.resolve(import.meta.dirname, "..");
const assetRoot = path.join(skillRoot, "assets/agent-skills-benchmark");
const allowedModes = new Set(["native-provider", "hybrid-codex-target", "codex-cli-all"]);
const visualEvalPolicies = new Set(["auto", "full", "text-only"]);
const excludedDirectories = [".git", ".venv", "node_modules", "__pycache__"];

const safeEnvExpansionHelper = `
def _expand_safe_env_placeholders(value: Any) -> Any:
    """Expand allowlisted \${ENV} strings without materializing secrets."""
    if isinstance(value, dict):
        return {key: _expand_safe_env_placeholders(val) for key, val in value.items()}
    if isinstance(value, list):
        return [_expand_safe_env_placeholders(item) for item in value]
    if isinstance(value, str) and value.startswith("\${") and value.endswith("}"):
        env_name = value[2:-1]
        if env_name in _ENV_PLACEHOLDER_ALLOWLIST and os.environ.get(env_name):
            return os.environ[env_name]
    return value

`;

const usage = `Usage: node prepare-local-skillopt-adapter.mjs --skill <skill> [options]

Options:
  --skillopt <path>
  --mode <native-provider|hybrid-codex-target|codex-cli-all>
  --run-profile <official-parity|exploratory>
  --visual-eval-policy <auto|full|text-only>
  --run-name <name>
  --json
  --help`;

const flags = new Map([["--json", ["json", true]]]);

const valueOptions = new Map([
  ["--skillopt", "skillopt"],
  ["--skill", "skill"],
  ["--mode", "mode"],
  ["--run-name", "runName"],
  ["--run-profile", "runProfile"],
  ["--visual-eval-policy", "visualEvalPolicy"],
]);

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const parseArgs = function parseArgs(argv) {
  const args = {
    skillopt: ".agents/tools/SkillOpt",
    mode: "hybrid-codex-target",
    runName: defaultRunName(),
    runProfile: null,
    visualEvalPolicy: "auto",
    json: false,
  };

  readOptions(args, argv, { flags, values: valueOptions, usage });
  validateOption(allowedModes, args.mode, "mode");
  validateOption(visualEvalPolicies, args.visualEvalPolicy, "visual eval policy");
  args.runProfile = resolveRunProfile(args);

  if (args.mode === "codex-cli-all" && args.runProfile === "official-parity") {
    fail("codex-cli-all is exploratory only; choose --run-profile exploratory");
  }

  return args;
};

const relativeRoot = function relativeRoot(file) {
  return path.relative(root, file).replaceAll("\\", "/");
};

const readPatchFile = (skillOptPath, relativeFile) => {
  const file = path.join(skillOptPath, relativeFile);
  const display = relativeFile.replaceAll("\\", "/");

  return fs.existsSync(file)
    ? { file, display, text: fs.readFileSync(file, "utf-8") }
    : { file: display, status: "not_found" };
};

const patchRegistryFile = function patchRegistryFile(skillOptPath, relativeFile) {
  const loaded = readPatchFile(skillOptPath, relativeFile);

  if (loaded.status === "not_found") {
    return loaded;
  }

  const { file, display, text } = loaded;

  if (/_ENV_REGISTRY\[['"]agent_skills['"]\]/u.test(text)) {
    return { file: display, status: "already_patched" };
  }

  const patch = [
    "    try:",
    "        from skillopt.envs.agent_skills.adapter import AgentSkillsAdapter",
    '        _ENV_REGISTRY["agent_skills"] = AgentSkillsAdapter',
    "    except ImportError:",
    "        pass",
    "",
  ].join("\n");

  const anchor = /\n\n(?<definition>def get_adapter\(cfg(?:: dict)?\):)/u;

  if (!text.includes("def _register_builtins()") || !anchor.test(text)) {
    return { file: display, status: "unknown_shape", action: "manual_registry_review_required" };
  }

  const updated = text.replace(anchor, `\n${patch}\n$1`);
  fs.writeFileSync(file, updated, "utf-8");

  return { file: display, status: "patched", action: "inserted_agent_skills_registry" };
};

const requiredEnvMarkers = [
  "_ENV_PLACEHOLDER_ALLOWLIST",
  ...SAFE_MODEL_ENV_PLACEHOLDERS.map((name) => JSON.stringify(name)),
  "def _expand_safe_env_placeholders",
  "env_name in _ENV_PLACEHOLDER_ALLOWLIST",
  "os.environ[env_name]",
  "cfg = _expand_safe_env_placeholders(cfg)",
];

const ensureConfigEnvAllowlist = function ensureConfigEnvAllowlist(text) {
  const block = `
_ENV_PLACEHOLDER_ALLOWLIST = frozenset({
${SAFE_MODEL_ENV_PLACEHOLDERS.map((name) => `    ${JSON.stringify(name)},`).join("\n")}
})
`;

  const existingAllowlist =
    /^_ENV_PLACEHOLDER_ALLOWLIST\s*=\s*frozenset\(\s*(?:\{[\s\S]*?\}\s*)?\)\r?\n?/mu;

  if (existingAllowlist.test(text)) {
    return text.replace(existingAllowlist, block);
  }

  return text.replace(
    /(?<sections>_STRUCTURED_SECTIONS = frozenset\(\{\n[\s\S]*?\n\}\)\n)/u,
    `$1${block}`,
  );
};

const patchConfigEnvExpansion = function patchConfigEnvExpansion(skillOptPath) {
  const relativeFile = "skillopt/config.py";
  const file = path.join(skillOptPath, relativeFile);
  const display = relativeFile.replaceAll("\\", "/");
  const manualReview = {
    file: display,
    status: "unknown_shape",
    action: "manual_config_review_required",
  };

  if (!fs.existsSync(file)) {
    return { file: display, status: "not_found" };
  }

  const text = fs.readFileSync(file, "utf-8");

  if (requiredEnvMarkers.every((marker) => text.includes(marker))) {
    return { file: display, status: "already_patched" };
  }

  if (
    !["_STRUCTURED_SECTIONS = frozenset({", "cfg = yaml.safe_load(f) or {}"].every((marker) =>
      text.includes(marker),
    )
  ) {
    return manualReview;
  }

  const withAllowlist = ensureConfigEnvAllowlist(text);

  const withHelper = withAllowlist.includes("def _expand_safe_env_placeholders")
    ? withAllowlist
    : withAllowlist.replace(
        /\n\n# ── YAML loading with _base_ inheritance/u,
        `\n\n${safeEnvExpansionHelper}# ── YAML loading with _base_ inheritance`,
      );

  const updated = withHelper.includes("cfg = _expand_safe_env_placeholders(cfg)")
    ? withHelper
    : withHelper.replace(
        "    with open(abs_path) as f:\n        cfg = yaml.safe_load(f) or {}\n",
        "    with open(abs_path) as f:\n        cfg = yaml.safe_load(f) or {}\n\n    cfg = _expand_safe_env_placeholders(cfg)\n",
      );

  if (!requiredEnvMarkers.every((marker) => updated.includes(marker))) {
    return manualReview;
  }

  fs.writeFileSync(file, updated, "utf-8");

  return { file: display, status: "patched", action: "inserted_safe_model_env_expansion" };
};

const patchTrainerStepOverride = function patchTrainerStepOverride(skillOptPath) {
  const relativeFile = "skillopt/engine/trainer.py";
  const loaded = readPatchFile(skillOptPath, relativeFile);

  if (loaded.status === "not_found") {
    return loaded;
  }

  const { file, display, text } = loaded;

  if (text.includes('requested_steps_per_epoch = int(cfg.get("steps_per_epoch", 0) or 0)')) {
    return { file: display, status: "already_patched" };
  }

  const before =
    / {8}train_size = _resolve_train_size\(cfg, dataloader\)\r?\n {8}steps_per_epoch = math\.ceil\(train_size \/ \(batch_size \* accumulation\)\)\r?\n {8}batches_per_epoch = steps_per_epoch \* accumulation\r?\n {8}total_steps = num_epochs \* steps_per_epoch/u;

  const after = [
    "        train_size = _resolve_train_size(cfg, dataloader)",
    '        requested_steps_per_epoch = int(cfg.get("steps_per_epoch", 0) or 0)',
    "        auto_steps_per_epoch = math.ceil(train_size / (batch_size * accumulation))",
    "        steps_per_epoch = requested_steps_per_epoch if requested_steps_per_epoch > 0 else auto_steps_per_epoch",
    "        batches_per_epoch = steps_per_epoch * accumulation",
    "        total_steps = num_epochs * steps_per_epoch",
  ].join("\n");

  if (!before.test(text)) {
    return { file: display, status: "unknown_shape", action: "manual_trainer_review_required" };
  }

  let updated = text.replace(before, after);

  const printBefore =
    / {8}print\(f"\\n {2}\[config\] epochs=\{num_epochs\} steps\/epoch=\{steps_per_epoch\} "\r?\n {14}f"\(auto\) accum=\{accumulation\} batch_size=\{batch_size\}"\)/u;

  const printAfter = [
    '        steps_source = "configured" if requested_steps_per_epoch > 0 else "auto"',
    '        print(f"\\n  [config] epochs={num_epochs} steps/epoch={steps_per_epoch} "',
    '              f"({steps_source}) accum={accumulation} batch_size={batch_size}")',
  ].join("\n");

  if (!printBefore.test(updated)) {
    return { file: display, status: "unknown_shape", action: "manual_trainer_review_required" };
  }

  updated = updated.replace(printBefore, printAfter);
  fs.writeFileSync(file, updated, "utf-8");

  return { file: display, status: "patched", action: "honored_train_steps_per_epoch" };
};

const args = parseArgs(process.argv.slice(2));
const skillOptPath = path.resolve(root, args.skillopt);

if (!fs.existsSync(skillOptPath)) {
  fail(`SkillOpt path does not exist: ${path.relative(root, skillOptPath)}`);
}

const envDir = path.join(skillOptPath, "skillopt/envs/agent_skills");
const promptDir = path.join(envDir, "prompts");
const configDir = path.join(skillOptPath, "configs/agent_skills");
const installedFiles = [];
const templateHashes = {};
const templateSources = {};

const installTemplate = function installTemplate(src, dest, replacements = null) {
  if (replacements) {
    let text = fs.readFileSync(src, "utf-8");

    for (const [from, to] of Object.entries(replacements)) {
      text = text.replaceAll(from, to);
    }

    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, text, "utf-8");
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }

  const relDest = relativeRoot(dest);
  installedFiles.push(relDest);
  templateHashes[relDest] = sha256(fs.readFileSync(dest));
  templateSources[relDest] = { source: relativeRoot(src), ...(replacements && { replacements }) };
};

for (const template of [
  "adapter.py.template",
  "dataloader.py.template",
  "rollout.py.template",
  "evaluator.py.template",
  "codex_cli_reflector.py.template",
]) {
  const dest = path.join(envDir, template.replace(/\.template$/u, ""));
  const src = path.join(assetRoot, template);
  installTemplate(src, dest);
}

const initPath = path.join(envDir, "__init__.py");

fs.mkdirSync(path.dirname(initPath), { recursive: true });

fs.writeFileSync(initPath, "from .adapter import AgentSkillsAdapter\n", "utf-8");

installedFiles.push(relativeRoot(initPath));

for (const prompt of walk(
  path.join(assetRoot, "prompts"),
  (file) => file.endsWith(".md"),
  excludedDirectories,
)) {
  const dest = path.join(promptDir, path.basename(prompt));
  installTemplate(prompt, dest);
}

for (const config of ["native-provider", "hybrid-codex-target", "codex-cli-all"]) {
  const src = path.join(assetRoot, `config.${config}.yaml`);
  const dest = path.join(configDir, `${config}.yaml`);
  installTemplate(src, dest);
}

let workBaseConfig = null;
let visualSplit = null;

if (args.skill) {
  const baseDestination = path.join(
    root,
    ".agents/skillopt-work",
    args.skill,
    "_base_/default.yaml",
  );
  const baseSource = path.join(skillOptPath, "configs/_base_/default.yaml");
  const baseSourceExists = fs.existsSync(baseSource);
  fs.mkdirSync(path.dirname(baseDestination), { recursive: true });

  if (baseSourceExists) {
    fs.copyFileSync(baseSource, baseDestination);
  } else {
    fs.writeFileSync(baseDestination, "{}\n", "utf-8");
  }

  const relativeBaseDestination = relativeRoot(baseDestination);
  installedFiles.push(relativeBaseDestination);
  workBaseConfig = {
    file: relativeBaseDestination,
    source: baseSourceExists ? relativeRoot(baseSource) : "generated-empty-base",
  };

  const workConfigDir = path.join(root, ".agents/skillopt-work", args.skill, "configs");
  const drawioCli = detectDrawioCli();
  const full = generatedSplitStats(root, args.skill, "data");
  const textOnly = generatedSplitStats(root, args.skill, "data-text-only");

  const effectivePolicy = selectVisualPolicy({
    requestedPolicy: args.visualEvalPolicy,
    visualCases: full.visual_assertion_cases,
    mode: args.mode,
    textOnlyAvailable: textOnly.exists,
    drawioInstalled: drawioCli.installed,
  });

  const splitDir = `.agents/skillopt-work/${args.skill}/${effectivePolicy === "text-only" ? "data-text-only" : "data"}`;
  let reason = "full split selected";

  if (args.visualEvalPolicy === "text-only") {
    reason = "text-only split requested";
  } else if (args.visualEvalPolicy === "auto" && effectivePolicy === "text-only") {
    reason =
      args.mode === "native-provider"
        ? "provider chat targets cannot create artifacts; using generated text-only split"
        : "draw.io Desktop CLI missing; using generated text-only split";
  } else if (args.visualEvalPolicy === "auto") {
    reason = drawioCli.installed
      ? "draw.io Desktop CLI available; using full split"
      : "no generated text-only fallback was available; using full split";
  }

  visualSplit = {
    requested_policy: args.visualEvalPolicy,
    effective_policy: effectivePolicy,
    split_dir: splitDir,
    drawio_cli: drawioCli,
    full,
    text_only: textOnly,
    reason,
  };

  for (const config of ["native-provider", "hybrid-codex-target", "codex-cli-all"]) {
    const src = path.join(assetRoot, `config.${config}.yaml`);
    const dest = path.join(workConfigDir, `agent-skills.${config}.yaml`);

    const replacements = {
      "<skill>": args.skill,
      "<run-name>": args.runName,
      "<run-profile>": config === "codex-cli-all" ? "exploratory" : args.runProfile,
      "<split-dir>": visualSplit.split_dir,
      "<visual-eval-policy>": visualSplit.effective_policy,
    };

    installTemplate(src, dest, replacements);
  }
}

const targetManifestPath = args.skill
  ? path.join(root, ".agents/skillopt-work", args.skill, "adapter-manifest.json")
  : null;

const legacyManifestPath = path.join(root, ".agents/skillopt-work/adapter-manifest.json");
const codexExecSupport = findCodexExec(skillOptPath, excludedDirectories);

const patchFiles = [
  ...["scripts/train.py", "scripts/eval_only.py"].map((file) =>
    patchRegistryFile(skillOptPath, file),
  ),
  patchConfigEnvExpansion(skillOptPath),
  patchTrainerStepOverride(skillOptPath),
];

const registryPatch = {
  status: patchFiles.every((file) => ["patched", "already_patched"].includes(file.status))
    ? "ready"
    : "review_required",
  files: patchFiles,
};

const commit = recordedSkillOptCommit(
  skillOptPath,
  path.join(root, ".agents/tools/SkillOpt.commit"),
);

const parityStatus =
  args.mode === "codex-cli-all" || args.runProfile !== "official-parity"
    ? "exploratory"
    : "setup_generated";

const parityGaps = [];

if (args.mode === "codex-cli-all") {
  parityGaps.push(
    "codex-cli-all is provider-free exploratory mode, not upstream-native optimizer parity",
  );
}

if (args.runProfile !== "official-parity") {
  parityGaps.push("run profile is exploratory");
}

if (args.mode === "hybrid-codex-target") {
  parityGaps.push(
    "target rollouts use Codex CLI instead of provider-backed direct chat",
    "hybrid profile scales batch size/workers down for local Codex execution",
  );
}

const bypassed = args.mode === "codex-cli-all" ? [...CODEX_CLI_BYPASSES] : [];
const localPatches = registryPatch.files.filter((file) => file.status === "patched");
const modelConfig = fs.readFileSync(path.join(assetRoot, `config.${args.mode}.yaml`), "utf-8");

const models = {
  optimizer: extractYamlLeafValue(modelConfig, "optimizer"),
  target: extractYamlLeafValue(modelConfig, "target"),
  judge: extractYamlLeafValue(modelConfig, "codex_cli_judge_model"),
  reflection: extractYamlLeafValue(modelConfig, "codex_cli_reflection_model"),
};

const manifest = {
  created_at: new Date().toISOString(),
  skillopt_path: path.relative(root, skillOptPath).replaceAll("\\", "/"),
  skillopt_commit: commit,
  skilloptCommit: commit,
  selected_mode: args.mode,
  mode: args.mode,
  run_profile: args.runProfile,
  runProfile: args.runProfile,
  visual_eval_policy_requested: args.visualEvalPolicy,
  visualEvalPolicyRequested: args.visualEvalPolicy,
  visual_eval_policy: visualSplit?.effective_policy ?? args.visualEvalPolicy,
  visualEvalPolicy: visualSplit?.effective_policy ?? args.visualEvalPolicy,
  visual_split: visualSplit,
  visualSplit,
  models,
  proof_target: args.skill || null,
  proofTarget: args.skill || null,
  dataset_thresholds: {
    exploratory_minimum: { positive: 10, val: 3, test: 3 },
    official_recommended: { positive: 20, val: 5, test: 5 },
  },
  datasetThresholds: {
    exploratoryMinimum: { positive: 10, val: 3, test: 3 },
    officialRecommended: { positive: 20, val: 5, test: 5 },
  },
  official_parity_status: parityStatus,
  officialParityStatus: parityStatus,
  official_parity_gaps: parityGaps,
  officialParityGaps: parityGaps,
  upstream_behavior_bypassed: bypassed,
  upstreamBehaviorBypassed: bypassed,
  target_skill: args.skill || null,
  codex_exec_support: codexExecSupport
    ? { detected: true, evidence_file: codexExecSupport }
    : { detected: false, evidence_file: null },
  registry_patch: registryPatch,
  template_hashes: templateHashes,
  templateHashes,
  template_sources: templateSources,
  templateSources,
  local_patches: localPatches,
  localPatches,
  registry_patch_scope: "ignored local SkillOpt clone only",
  work_base_config: args.skill ? workBaseConfig : null,
  installed_files: installedFiles,
  notes: [
    "Templates were copied into the ignored local SkillOpt clone.",
    "Generated work configs include a matching _base_/default.yaml under the target work directory.",
    "Codex CLI mode configs use judge_backend: codex_cli so semantic judging runs through local Codex login.",
    "codex-cli-all is exploratory because reflection, aggregation, and ranking are adapter-managed rather than upstream-native optimizer calls.",
    "codex-cli-all keeps slow update and meta skill disabled because those upstream epoch-boundary mechanisms call provider-backed chat_optimizer.",
    "If registry_patch reports manual review, inspect local SkillOpt entrypoints before training.",
    "visual_eval_policy auto uses the generated text-only split when visual evals exist and either the target is provider-backed or draw.io Desktop CLI is unavailable.",
  ],
};

if (targetManifestPath) {
  fs.mkdirSync(path.dirname(targetManifestPath), { recursive: true });
  fs.writeFileSync(targetManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  installedFiles.push(path.relative(root, targetManifestPath).replaceAll("\\", "/"));
}

fs.mkdirSync(path.dirname(legacyManifestPath), { recursive: true });

fs.writeFileSync(legacyManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");

installedFiles.push(path.relative(root, legacyManifestPath).replaceAll("\\", "/"));

if (registryPatch.status !== "ready") {
  if (args.json) {
    console.log(JSON.stringify(manifest, null, 2));
  } else {
    console.error(
      `Adapter manifest written for review: ${path.relative(root, targetManifestPath || legacyManifestPath).replaceAll("\\", "/")}`,
    );
  }

  fail(
    `Local SkillOpt registry/config patch status is ${registryPatch.status}; inspect adapter-manifest.json before training.`,
  );
}

if (args.json) {
  console.log(JSON.stringify(manifest, null, 2));
} else {
  console.log(
    `Prepared local SkillOpt adapter at ${path.relative(root, envDir).replaceAll("\\", "/")}`,
  );
  console.log(
    `Manifest: ${path.relative(root, targetManifestPath || legacyManifestPath).replaceAll("\\", "/")}`,
  );
  console.log(`Run profile: ${args.runProfile}`);
  console.log(`Official-parity status: ${manifest.official_parity_status}`);
  console.log(`codex_exec support: ${codexExecSupport ? "detected" : "not detected"}`);
}
