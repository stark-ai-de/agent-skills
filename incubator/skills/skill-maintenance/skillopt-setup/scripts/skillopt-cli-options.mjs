const modes = new Set(["native-provider", "hybrid-codex-target", "codex-cli-all"]);
const runProfiles = new Set(["official-parity", "exploratory"]);
const pythonManagers = new Set(["auto", "uv", "local"]);

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

export const defaultRunProfile = function defaultRunProfile(mode) {
  return mode === "codex-cli-all" ? "exploratory" : "official-parity";
};

const readOption = function readOption(args, option, argv, { flags, values, usage }) {
  if (option === "--help" || option === "-h") {
    console.log(usage);
    process.exit(0);
  }

  const flag = flags.get(option);

  if (flag) {
    const [key, value] = flag;

    args[key] = value;

    return;
  }

  const key = values.get(option);

  if (!key) {
    fail(`Unknown argument: ${option}`);
  }

  args[key] = argv.next().value;
};

export const validateOption = function validateOption(allowed, value, label) {
  if (!allowed.has(value)) {
    fail(`Unsupported ${label}: ${value}`);
  }
};

export const readOptions = function readOptions(args, argv, options) {
  const tokens = argv.values();

  for (const token of tokens) {
    readOption(args, token, tokens, options);
  }
};

export const validateExecutionOptions = function validateExecutionOptions(args) {
  validateOption(modes, args.mode, "mode");
  validateOption(pythonManagers, args.pythonManager, "python manager");
};

export const resolveRunProfile = function resolveRunProfile(args) {
  const profile = args.runProfile || defaultRunProfile(args.mode);

  validateOption(runProfiles, profile, "run profile");

  return profile;
};
