import path from "node:path";
import { ensurePythonReady } from "./setup-python-provision.mjs";
import { resolveUvCommand, supportsPython } from "./readiness-platform.mjs";

export const venvPython = function venvPython(skillOptPath) {
  return process.platform === "win32"
    ? path.join(skillOptPath, ".venv", "Scripts", "python.exe")
    : path.join(skillOptPath, ".venv", "bin", "python");
};

const selectPython = function selectPython(args, uvVersion, compatible) {
  if (args.pythonManager === "local") {
    return { selected: "local", action_required: compatible ? null : "local_python_incompatible" };
  }

  if (uvVersion) {
    return { selected: "uv", action_required: null };
  }

  if (args.installUv) {
    return { selected: "uv", action_required: "install_uv" };
  }

  if (args.pythonManager === "uv") {
    return { selected: null, action_required: "install_uv_or_install_manually" };
  }

  return { selected: null, action_required: compatible ? "choose_install_uv_or_local_python" : "install_uv" };
};

const detectPython = function detectPython(args, { resolveUvCommand: resolveUv, commandResult }) {
  const uvCommand = resolveUv();
  const uvVersion = uvCommand ? commandResult(uvCommand, ["--version"]).stdout.trim() : null;
  const localVersionResult = commandResult(args.python, ["--version"]);
  const localVersionText = (localVersionResult.stdout || localVersionResult.stderr).trim();
  const compatible = supportsPython(localVersionText);
  const selection = selectPython(args, uvVersion, compatible);

  return {
    ...selection,
    uv: {
      installed: Boolean(uvVersion),
      command: uvCommand,
      version: uvVersion,
    },
    local: {
      command: args.python,
      available: localVersionResult.ok,
      version: localVersionText || null,
      compatible,
    },
  };
};

export const createPythonSetup = function createPythonSetup({ root, commandExists, commandResult, run }) {
  const resolveUv = () => resolveUvCommand(commandExists);
  const detect = (args) => detectPython(args, { resolveUvCommand: resolveUv, commandResult });

  return {
    resolveUvCommand: resolveUv,
    detectPython: detect,
    ensurePythonReady: (args, skillOptPath, steps) =>
      ensurePythonReady(args, skillOptPath, steps, {
        root, run, venvPython, resolveUvCommand: resolveUv, detectPython: detect,
      }),
  };
};
