import os from "node:os";
import path from "node:path";
import { usage } from "./scan-reporting.mjs";

export const expandHome = function expandHome(value) {
  if (value === "~") {
    return os.homedir();
  }

  return value.startsWith("~/") ? path.join(os.homedir(), value.slice(2)) : path.resolve(value);
};

export const fail = function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const DEFAULT_MAX_FINDINGS = 100;

const valueOptions = new Map([
  ["--repo", ["repo", "a path"]],
  ["--claude-home", ["claudeHome", "a path"]],
  ["--memory-dir", ["explicitMemoryDir", "a path"]],
  ["--max-findings", ["maxFindings", "a positive integer"]],
]);

const parseLimit = function parseLimit(value) {
  const match = /^[+-]?[0-9]+/u.exec(value.trimStart());
  const limit = Number(match?.[0]);

  if (!Number.isSafeInteger(limit) || limit < 1) {
    fail("--max-findings requires a positive integer.");
  }

  return limit;
};

const readOption = function readOption(options, arg, value, { showUsage, allowedOptions }) {
  if (arg === "-h" || arg === "--help") {
    showUsage();
    process.exit(0);
  }

  if (arg === "--json") {
    options.format = "json";

    return 0;
  }

  const option = allowedOptions.get(arg);

  if (!option) {
    fail(`unknown argument: ${arg}`);
  }

  const [key, expected] = option;

  if (!value) {
    fail(`${arg} requires ${expected}.`);
  }

  options[key] = key === "maxFindings" ? parseLimit(value) : value;

  return 1;
};

export const parseArgs = function parseArgs({ showUsage = usage, allowMaxFindings = true } = {}) {
  const options = {
    repo: process.cwd(),
    claudeHome: path.join(os.homedir(), ".claude"),
    explicitMemoryDir: null,
    format: "text",
    maxFindings: DEFAULT_MAX_FINDINGS,
  };

  const allowedOptions = new Map(valueOptions);

  if (!allowMaxFindings) {
    allowedOptions.delete("--max-findings");
  }

  const args = process.argv.slice(2);

  for (let i = 0; i < args.length; i += 1) {
    i += readOption(options, args[i], args[i + 1], { showUsage, allowedOptions });
  }

  const { claudeHome, explicitMemoryDir, repo } = options;

  return {
    ...options,
    claudeHome: expandHome(claudeHome),
    explicitMemoryDir: explicitMemoryDir ? expandHome(explicitMemoryDir) : null,
    repo: path.resolve(repo),
  };
};
