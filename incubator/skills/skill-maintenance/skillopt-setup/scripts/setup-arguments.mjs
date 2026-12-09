import { readOptions, resolveRunProfile, validateExecutionOptions, validateOption } from "./skillopt-cli-options.mjs";

const existingSetupChoices = new Set(["reuse"]);
const visualEvalPolicies = new Set(["auto", "full", "text-only"]);

const usage = `Usage: node setup-skillopt-local.mjs --skill <skill> [options]

Dry-run is the default. Add --approved for production-grade setup.

Options:
  --mode <native-provider|hybrid-codex-target|codex-cli-all>
  --python-manager <auto|uv|local>
  --python-version <version>
  --python <command>
  --install-uv
  --approved
  --cleanup-only
  --existing-setup-choice <reuse>
  --run-profile <official-parity|exploratory>
  --visual-eval-policy <auto|full|text-only>
  --probe-codex
  --no-codex-probe
  --strict-training-ready
  --skip-install
  --run-name <name>
  --skillopt <path>
  --repo <url>
  --ref <git-ref>
  --seed <number>
  --json
  --help`;

export const defaultRunName = function defaultRunName() {
  const stamp = new Date().toISOString().replaceAll(/[-:]/gu, "").replace(/\..+$/u, "Z");

  return `run-${stamp}`;
};

const setupDefaults = function setupDefaults() {
  return {
    approved: false,
    json: false,
    mode: "hybrid-codex-target",
    runName: defaultRunName(),
    repo: "https://github.com/microsoft/SkillOpt.git",
    ref: null,
    skillopt: ".agents/tools/SkillOpt",
    python: "python3",
    pythonManager: "auto",
    pythonVersion: "3.10",
    installUv: false,
    skipInstall: false,
    probeCodex: false,
    strictTrainingReady: false,
    resetExisting: false,
    cleanupOnly: false,
    existingSetupChoice: null,
    seed: "42",
    runProfile: null,
    visualEvalPolicy: "auto",
  };
};

const flagOptions = new Map([
  ["--approved", ["approved", true]],
  ["--json", ["json", true]],
  ["--install-uv", ["installUv", true]],
  ["--skip-install", ["skipInstall", true]],
  ["--probe-codex", ["probeCodex", true]],
  ["--no-codex-probe", ["probeCodex", false]],
  ["--strict-training-ready", ["strictTrainingReady", true]],
  ["--reset-existing", ["resetExisting", true]],
  ["--cleanup-only", ["cleanupOnly", true]],
]);

const valueOptions = new Map([
  ["--skill", "skill"],
  ["--mode", "mode"],
  ["--run-name", "runName"],
  ["--repo", "repo"],
  ["--ref", "ref"],
  ["--skillopt", "skillopt"],
  ["--python", "python"],
  ["--python-manager", "pythonManager"],
  ["--python-version", "pythonVersion"],
  ["--existing-setup-choice", "existingSetupChoice"],
  ["--run-profile", "runProfile"],
  ["--visual-eval-policy", "visualEvalPolicy"],
  ["--seed", "seed"],
]);

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const validateOptions = function validateOptions(args) {
  if (!args.skill) {
    fail("--skill is required");
  }

  validateExecutionOptions(args);
  validateOption(visualEvalPolicies, args.visualEvalPolicy, "visual eval policy");

  if (args.existingSetupChoice) {
    validateOption(existingSetupChoices, args.existingSetupChoice, "existing setup choice");
  }

  args.runProfile = resolveRunProfile(args);

  if (args.mode === "codex-cli-all" && args.runProfile === "official-parity") {
    fail("codex-cli-all is exploratory only; choose --run-profile exploratory");
  }
};

export const parseSetupArgs = function parseSetupArgs(argv) {
  const args = setupDefaults();

  readOptions(args, argv, { flags: flagOptions, values: valueOptions, usage });
  validateOptions(args);

  return args;
};
