import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const validatedSkillsCliOverride = function validatedSkillsCliOverride() {
  const rawValue = process.env.SKILLS_SMOKE_CLI;

  if (rawValue === undefined) {
    return;
  }

  const value = rawValue.trim();

  if (!value) {
    throw new Error("SKILLS_SMOKE_CLI must not be empty when configured.");
  }

  if (!path.isAbsolute(value)) {
    throw new Error("SKILLS_SMOKE_CLI must be an absolute path.");
  }

  let stat;

  try {
    stat = fs.statSync(value);
  } catch {
    throw new Error("SKILLS_SMOKE_CLI must reference an existing file.");
  }

  if (!stat.isFile()) {
    throw new Error("SKILLS_SMOKE_CLI must reference a regular file.");
  }

  try {
    fs.accessSync(value, fs.constants.X_OK);
  } catch {
    throw new Error("SKILLS_SMOKE_CLI must reference an executable file.");
  }

  return value;
};

const validatedForceTtySetting = function validatedForceTtySetting() {
  const rawValue = process.env.SKILLS_SMOKE_FORCE_TTY;

  if (rawValue === undefined) {
    return false;
  }

  const value = rawValue.trim();

  if (!new Set(["0", "1"]).has(value)) {
    throw new Error("SKILLS_SMOKE_FORCE_TTY must be either 0 or 1 when configured.");
  }

  return value === "1";
};

const shellQuote = function shellQuote(argument) {
  return `'${String(argument).replaceAll("'", `'"'"'`)}'`;
};

export const createSkillsCliRunner = function createSkillsCliRunner(defaultArguments) {
  const configuredSkillsCli = validatedSkillsCliOverride();
  const forceSkillsCliTty = validatedForceTtySetting();

  if (forceSkillsCliTty && !configuredSkillsCli) {
    throw new Error("SKILLS_SMOKE_FORCE_TTY requires an explicit SKILLS_SMOKE_CLI.");
  }

  const smokeEnvironment = {
    ...process.env,
    DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
  };

  if (!configuredSkillsCli) {
    smokeEnvironment.CI = "1";
  }

  const skillsCommand = configuredSkillsCli || "pnpm";
  const skillsPrefixArguments = configuredSkillsCli ? [] : defaultArguments;

  return function runSkills(arguments_, cwd) {
    const command = forceSkillsCliTty ? "script" : skillsCommand;

    const commandArguments = forceSkillsCliTty
      ? [
          "-qec",
          [skillsCommand, ...skillsPrefixArguments, ...arguments_].map(shellQuote).join(" "),
          "/dev/null",
        ]
      : [...skillsPrefixArguments, ...arguments_];

    return spawnSync(command, commandArguments, {
      cwd,
      encoding: "utf-8",
      env: smokeEnvironment,
      stdio: ["ignore", "pipe", "pipe"],
    });
  };
};
