import fs from "node:fs";
import path from "node:path";
import { configPathForMode, readText } from "./readiness-config-profile.mjs";
import { parseCliOptions, parseYamlKeys } from "./readiness-config-values.mjs";

const localPythonCommand = function localPythonCommand(skillOptPath, resolveUvCommand) {
  const venv =
    process.platform === "win32"
      ? path.join(skillOptPath, ".venv", "Scripts", "python.exe")
      : path.join(skillOptPath, ".venv", "bin", "python");

  if (fs.existsSync(venv)) {
    return { command: venv, argsPrefix: [] };
  }

  const uv = resolveUvCommand();

  return uv ? { command: uv, argsPrefix: ["run", "python"] } : null;
};

const localHelpOptions = function localHelpOptions(
  skillOptPath,
  script,
  { commandResult, resolveUvCommand },
) {
  const python = localPythonCommand(skillOptPath, resolveUvCommand);

  if (!python) {
    return {
      ok: false,
      options: new Set(),
      error: "uv or SkillOpt virtualenv unavailable",
    };
  }

  const result = commandResult(python.command, [...python.argsPrefix, script, "--help"], {
    cwd: skillOptPath,
    timeout: 60_000,
  });

  if (!result.ok) {
    return {
      ok: false,
      options: new Set(),
      error: result.stderr || result.stdout || "help failed",
    };
  }

  return {
    ok: true,
    options: parseCliOptions(result.stdout || result.stderr),
    error: null,
  };
};

const adapterConfigKeys = function adapterConfigKeys(skillOptPath, skillRoot) {
  const candidates = [
    path.join(skillOptPath, "skillopt/envs/agent_skills/adapter.py"),
    path.join(skillRoot, "assets/agent-skills-benchmark/adapter.py.template"),
  ];

  const keys = new Set([
    "_base_",
    "env",
    "train",
    "gradient",
    "optimizer",
    "evaluation",
    "model",
    "name",
    "run_profile",
  ]);

  for (const file of candidates) {
    const text = readText(file);

    if (!text) {
      continue;
    }

    for (const match of text.matchAll(/^\s{8}(?<key>[a-zA-Z_][a-zA-Z0-9_]*)[=,]/gmu)) {
      keys.add(match.groups.key);
    }

    for (const match of text.matchAll(/"(?<key>[a-zA-Z_][a-zA-Z0-9_]*)"/gu)) {
      keys.add(match.groups.key);
    }
  }

  return keys;
};

const structuredConfigPaths = function structuredConfigPaths(skillOptPath) {
  const configPy = path.join(skillOptPath, "skillopt/config.py");
  const text = readText(configPy);

  return new Set(
    [...text.matchAll(/"(?<keyPath>[a-z]+\.[a-zA-Z0-9_]+)"\s*:/gu)].map(
      (match) => match.groups.keyPath,
    ),
  );
};

const unsupportedConfigKeys = function unsupportedConfigKeys(text, supported, supportedPaths) {
  const keys = parseYamlKeys(text);
  const unsupportedKeys = [];

  for (const { key, path: keyPath } of keys) {
    const prefix = `${keyPath}.`;

    if (keys.some((other) => other.path.startsWith(prefix))) {
      continue;
    }

    if (!supported.has(key) && !supportedPaths.has(keyPath)) {
      unsupportedKeys.push({ key, path: keyPath });
    }
  }

  return unsupportedKeys;
};

export const configSchemaCheck = function configSchemaCheck(skillName, mode, context) {
  const { root, skillRoot } = context;
  const skillOptPath = path.join(root, ".agents/tools/SkillOpt");
  const configPath = configPathForMode(skillName, mode, context);
  const text = readText(configPath);

  if (!text) {
    return {
      status: "missing_config",
      configPath: path.relative(root, configPath).replaceAll("\\", "/"),
      unsupportedKeys: [],
      checkedAgainst: [],
    };
  }

  if (!fs.existsSync(skillOptPath)) {
    return {
      status: "unavailable",
      configPath: path.relative(root, configPath).replaceAll("\\", "/"),
      unsupportedKeys: [],
      checkedAgainst: ["tracked adapter template"],
      reason: "local SkillOpt clone is missing",
    };
  }

  const trainHelp = localHelpOptions(skillOptPath, "scripts/train.py", context);
  const evalHelp = localHelpOptions(skillOptPath, "scripts/eval_only.py", context);
  const supported = adapterConfigKeys(skillOptPath, skillRoot);
  const supportedPaths = structuredConfigPaths(skillOptPath);

  for (const option of [...trainHelp.options, ...evalHelp.options]) {
    supported.add(option);
  }

  const unsupportedKeys = unsupportedConfigKeys(text, supported, supportedPaths);

  return {
    status: unsupportedKeys.length ? "review_required" : "passed",
    configPath: path.relative(root, configPath).replaceAll("\\", "/"),
    unsupportedKeys,
    checkedAgainst: [
      trainHelp.ok ? "local scripts/train.py --help" : `train help unavailable: ${trainHelp.error}`,
      evalHelp.ok
        ? "local scripts/eval_only.py --help"
        : `eval help unavailable: ${evalHelp.error}`,
      "agent_skills adapter constructor/template keys",
    ],
  };
};
