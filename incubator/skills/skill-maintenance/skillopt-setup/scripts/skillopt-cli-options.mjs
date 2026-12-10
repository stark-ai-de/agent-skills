import { fail, parseOptions } from "./cli-options.mjs";
import { defaultRunProfile } from "./run-metadata.mjs";

const modes = new Set(["native-provider", "hybrid-codex-target", "codex-cli-all"]);
const runProfiles = new Set(["official-parity", "exploratory"]);
const pythonManagers = new Set(["auto", "uv", "local"]);

export const validateOption = function validateOption(allowed, value, label) {
  if (!allowed.has(value)) {
    fail(`Unsupported ${label}: ${value}`);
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

export const readOptions = (args, argv, { flags, values, usage }) => {
  const options = Object.fromEntries([
    ...[...flags].map(([option, [name, value]]) => [option, { [name]: value }]),
    ...[...values].map(([option, name]) => [option, { read: (value) => ({ [name]: value }) }]),
  ]);

  Object.assign(
    args,
    parseOptions(argv, args, options, () => console.log(usage)),
  );
};
