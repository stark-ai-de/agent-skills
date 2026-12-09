import fs from "node:fs";

import { parseYamlSubset } from "./gateway-yaml-config.mjs";

const blockedConfigKeys = new Set(["__proto__", "prototype", "constructor"]);
const isConfigRecord = (value) => Object.prototype.toString.call(value) === "[object Object]";

export const readConfigFile = function readConfigFile(file) {
  if (!file) {
    return {};
  }

  const text = fs.readFileSync(file, "utf-8");

  if (file.endsWith(".json")) {
    return JSON.parse(text);
  }

  if (file.endsWith(".yaml") || file.endsWith(".yml")) {
    return parseYamlSubset(text, blockedConfigKeys);
  }

  throw new Error(`Unsupported config extension for ${file}; use .json, .yaml, or .yml`);
};

const rejectBlockedConfigKeys = function rejectBlockedConfigKeys(value) {
  if (!isConfigRecord(value)) {
    return;
  }

  for (const [key, child] of Object.entries(value)) {
    if (blockedConfigKeys.has(key)) {
      throw new Error(`Unsupported config key: ${key}`);
    }

    rejectBlockedConfigKeys(child);
  }
};

export const mergeConfig = function mergeConfig(base, override) {
  if (!isConfigRecord(override)) {
    return base;
  }

  const merged = { ...base };

  for (const [key, value] of Object.entries(override)) {
    if (blockedConfigKeys.has(key)) {
      throw new Error(`Unsupported config key: ${key}`);
    }

    rejectBlockedConfigKeys(value);
    merged[key] = isConfigRecord(value) && isConfigRecord(base[key])
      ? mergeConfig(base[key], value)
      : value;
  }

  return merged;
};
