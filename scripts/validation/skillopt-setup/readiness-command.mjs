import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const timeout = 30_000;
const encoding = "utf-8";
const runAsync = promisify(execFile);

const commandArgs = (skillRoot, { skillName, mode, extraArgs = [] }) => [
  path.join(skillRoot, "scripts/check-skillopt-readiness.mjs"),
  "--skill",
  skillName,
  "--mode",
  mode,
  "--run-profile",
  mode === "codex-cli-all" ? "exploratory" : "official-parity",
  "--no-codex-probe",
  "--json",
  ...extraArgs,
];

const parseReadinessOutput = (result) => {
  try {
    return { result, parsed: JSON.parse(result.stdout) };
  } catch (error) {
    throw new Error(
      `readiness JSON smoke returned invalid JSON: ${result.status}\n${result.stdout}\n${result.stderr}`,
      { cause: error },
    );
  }
};

export const createReadinessRunner = (skillRoot) => {
  const runReadinessJson = (tempRepo, skillName, mode, { extraArgs, env = process.env } = {}) => {
    const args = commandArgs(skillRoot, { skillName, mode, extraArgs });
    const result = spawnSync(process.execPath, args, { cwd: tempRepo, env, encoding, timeout });

    return parseReadinessOutput(result);
  };

  const runReadinessJsonAsync = async ({ tempRepo, env, ...request }) => {
    const args = commandArgs(skillRoot, request);
    let result;

    try {
      const output = await runAsync(process.execPath, args, {
        cwd: tempRepo,
        env,
        encoding,
        timeout,
      });

      result = { ...output, status: 0 };
    } catch (error) {
      if (!Number.isInteger(error.code)) {
        throw error;
      }

      result = { stdout: error.stdout, stderr: error.stderr, status: error.code };
    }

    return parseReadinessOutput(result);
  };

  return { runReadinessJson, runReadinessJsonAsync };
};

export const providerTestEnv = (extra = {}) => {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) =>
        !/(?:OPENAI|ANTHROPIC|MINIMAX)|^SKILLOPT_(?:OPTIMIZER|TARGET|JUDGE|REFLECTION)_MODEL$/u.test(
          name,
        ),
    ),
  );

  return { ...env, ...extra };
};

export const run = function run(name, command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    encoding: "utf-8",
    timeout: 30_000,
    ...options,
  });

  const output = `${result.stdout || ""}${result.stderr || ""}`;

  if (result.error) {
    assert.fail(`${name}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    assert.fail(`${name}: expected exit 0, got ${result.status}\n${output}`);
  }

  return output;
};

export const hasPython3 = function hasPython3() {
  const probe = spawnSync("python3", ["--version"], {
    cwd: process.cwd(),
    encoding: "utf-8",
    timeout: 30_000,
  });

  return !probe.error && probe.status === 0;
};
