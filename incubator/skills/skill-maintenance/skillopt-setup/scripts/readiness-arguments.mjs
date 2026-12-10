import {
  readOptions,
  resolveRunProfile,
  validateExecutionOptions,
} from "./skillopt-cli-options.mjs";

const usage = `Usage: node check-skillopt-readiness.mjs --skill <skill> [options]

Options:
  --mode <native-provider|hybrid-codex-target|codex-cli-all>
  --run-profile <official-parity|exploratory>
  --python-manager <auto|uv|local>
  --python <command>
  --setup-only
  --strict-training-ready
  --codex-probe
  --no-codex-probe
  --json
  --help`;

const flags = new Map([
  ["--json", ["json", true]],
  ["--setup-only", ["setupOnly", true]],
  ["--strict-training-ready", ["strictTrainingReady", true]],
  ["--codex-probe", ["codexProbe", true]],
  ["--no-codex-probe", ["codexProbe", false]],
]);

const values = new Map([
  ["--skill", "skill"],
  ["--mode", "mode"],
  ["--python", "python"],
  ["--python-manager", "pythonManager"],
  ["--run-profile", "runProfile"],
]);

export const parseReadinessArgs = function parseReadinessArgs(argv) {
  const args = {
    mode: "hybrid-codex-target",
    json: false,
    setupOnly: false,
    codexProbe: false,
    strictTrainingReady: false,
    python: "python3",
    pythonManager: "auto",
    runProfile: null,
  };

  readOptions(args, argv, { flags, values, usage });
  validateExecutionOptions(args);

  args.runProfile = resolveRunProfile(args);

  return args;
};
