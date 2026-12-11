import path from "node:path";
import { spawnSync } from "node:child_process";
import { inspectDrawioExecutable } from "../render-drawio.mjs";
import { resolveCommandPath } from "./resolve-command-path.mjs";
import {
  MAX_COMMAND_OUTPUT_CHARS as MAX_OUTPUT_CHARS,
  capabilityRedaction,
  commandOutput,
} from "./render-command-diagnostics.mjs";

const { redactPath, redactCommand, redactDiagnostic } = capabilityRedaction;
const MAX_SPAWN_OUTPUT_CHARS = 64 * 1024;

const updateVersionResult = (result, command, probe) => {
  if (!probe.error && probe.status === 0) {
    result.status = "available";
    result.version = redactDiagnostic(
      commandOutput(probe, MAX_OUTPUT_CHARS, { stdoutFirst: true }),
    );
  } else if (probe.error?.code === "ETIMEDOUT") {
    result.diagnostics.push("version probe timed out");
  } else if (probe.error) {
    result.diagnostics.push(`version probe failed for ${redactCommand(command)}`);
  } else {
    result.diagnostics.push(`version probe exited ${probe.status}`);
  }
};

const commandResult = (command, resolved, descriptor) => {
  const available = Boolean(descriptor.executable && !descriptor.stale);

  return {
    command: redactCommand(command),
    path: redactPath(descriptor.resolvedPath || resolved),
    terminalPath: redactPath(descriptor.terminalPath),
    available,
    status: available ? "indeterminate" : "missing",
    executable: Boolean(descriptor.executable),
    stale: Boolean(descriptor.stale),
    version: null,
    diagnostics: descriptor.diagnostics?.map((item) => redactDiagnostic(item)).slice(0, 4) || [],
  };
};

const probeExecutableVersion = (result, command, preferredCommand, options) => {
  const { args, env, timeout } = options;

  const probeCommand =
    preferredCommand ||
    (/^node(?:\.exe)?$/iu.test(path.basename(command)) ? process.execPath : command);

  const probe = spawnSync(probeCommand, args, {
    encoding: "utf-8",
    env,
    timeout,
    maxBuffer: MAX_SPAWN_OUTPUT_CHARS,
  });

  updateVersionResult(result, command, probe);
};

const commandSearchOptions = (env) => ({
  pathValue: env.PATH ?? process.env.PATH ?? "",
  platform: process.platform,
  pathext: env.PATHEXT,
});

export const executableInfo = function executableInfo(
  command,
  { args = ["--version"], env = process.env, timeout = 2000, runProbe = true },
) {
  const commandOptions = commandSearchOptions(env);

  const resolved = resolveCommandPath(command, commandOptions);
  const descriptor = inspectDrawioExecutable(command, commandOptions);

  const result = commandResult(command, resolved, descriptor);

  if (!result.available || !runProbe || descriptor.crossBoundary) {
    return result;
  }

  probeExecutableVersion(result, command, descriptor.probeCommand, { args, env, timeout });

  return result;
};

export const probeRuntime = function probeRuntime(command, { env = process.env } = {}) {
  const result = executableInfo(command, { env });

  return {
    ...result,
    name: redactCommand(command),
    platform: process.platform,
    arch: process.arch,
  };
};

export const probePython = function probePython({ env = process.env } = {}) {
  const result = probeRuntime("python3", { env });

  return { ...result, validatorAvailable: result.status === "available" };
};

export const probeNode = function probeNode({ env = process.env } = {}) {
  const result = probeRuntime("node", { env });
  const majorMatch = result.version?.match(/(?:^|\s)v?(?<major>\d+)(?:\.|\s|$)/u);
  const major = majorMatch ? Number(majorMatch[1]) : null;

  return {
    ...result,
    requiredMajor: 18,
    major,
    supported: Boolean(result.status === "available" && major >= 18),
  };
};
