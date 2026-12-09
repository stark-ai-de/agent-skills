export const argument = function argument(argv, name) {
  const index = argv.indexOf(name);
  const value = index === -1 ? null : (argv[index + 1] ?? null);

  return value && !value.startsWith("--") ? value : null;
};

export const validateTag = function validateTag(tag) {
  if (!/^v\d+\.\d+\.\d+$/u.test(tag ?? "")) {
    throw new Error("--tag must use vX.Y.Z");
  }

  return tag;
};

export const recoveryReleaseSha = function recoveryReleaseSha(argv) {
  const present = argv.includes("--recovery-release-sha");
  const value = argument(argv, "--recovery-release-sha");

  if (present && !/^[0-9a-f]{40}$/u.test(value ?? "")) {
    throw new Error("--recovery-release-sha must be one full lowercase 40-hex commit SHA");
  }

  return value;
};

const MUTATING_COMMANDS = new Set([
  "release-pr",
  "publish-plan",
  "publish",
  "approve",
  "post-release",
]);

export const requireConfirmation = function requireConfirmation(command, argv) {
  if (MUTATING_COMMANDS.has(command) && !argv.includes("--confirm")) {
    throw new Error(`${command} dispatches or approves hosted state; rerun with --confirm`);
  }
};
