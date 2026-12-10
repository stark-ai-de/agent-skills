import { spawnSync } from "node:child_process";

const GIT_STEERING_ENVIRONMENT_NAMES = new Set([
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_CEILING_DIRECTORIES",
  "GIT_COMMON_DIR",
  "GIT_CONFIG",
  "GIT_CONFIG_COUNT",
  "GIT_CONFIG_GLOBAL",
  "GIT_CONFIG_NOSYSTEM",
  "GIT_CONFIG_PARAMETERS",
  "GIT_CONFIG_SYSTEM",
  "GIT_DIR",
  "GIT_DISCOVERY_ACROSS_FILESYSTEM",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_INTERNAL_SUPER_PREFIX",
  "GIT_OBJECT_DIRECTORY",
  "GIT_PREFIX",
  "GIT_WORK_TREE",
]);

const GIT_CONFIG_ENTRY_PATTERN = /^GIT_CONFIG_(?:KEY|VALUE)_\d+$/u;

export const sanitizedGitEnvironment = function sanitizedGitEnvironment() {
  const environment = {};

  for (const [name, value] of Object.entries(process.env)) {
    const normalizedName = name.toUpperCase();

    if (
      GIT_STEERING_ENVIRONMENT_NAMES.has(normalizedName) ||
      GIT_CONFIG_ENTRY_PATTERN.test(normalizedName) ||
      normalizedName === "GIT_OPTIONAL_LOCKS"
    ) {
      continue;
    }

    environment[name] = value;
  }

  const nullGitConfig = process.platform === "win32" ? "NUL" : "/dev/null";
  environment.GIT_CONFIG_COUNT = "0";
  environment.GIT_CONFIG_GLOBAL = nullGitConfig;
  environment.GIT_CONFIG_NOSYSTEM = "1";
  environment.GIT_CONFIG_SYSTEM = nullGitConfig;
  environment.GIT_OPTIONAL_LOCKS = "0";

  return environment;
};

export const gitCommandOutput = function gitCommandOutput(
  repositoryRoot,
  environment,
  arguments_,
  label,
) {
  const result = spawnSync("git", arguments_, {
    cwd: repositoryRoot,
    env: environment,
    maxBuffer: 32 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (result.error) {
    throw new Error(`${label}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    const errorOutput = result.stderr?.length > 0 ? result.stderr : result.stdout;
    throw new Error(`${label}: ${errorOutput?.toString("utf-8").trim() || "unknown Git error"}`);
  }

  return result.stdout;
};
