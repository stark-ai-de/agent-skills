import fs from "node:fs";
import path from "node:path";

const readJson = function readJson(file, fallback = null) {
  if (!fs.existsSync(file)) {
    return fallback;
  }

  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return fallback;
  }
};

const readText = function readText(file, fallback = "") {
  return fs.existsSync(file) ? fs.readFileSync(file, "utf-8") : fallback;
};

export const relative = function relative(root, file) {
  return path.relative(root, file).replaceAll("\\", "/");
};

const extractConfigValue = function extractConfigValue(text, key) {
  const matches = [...String(text || "").matchAll(new RegExp(`^[ \\t]*${key}:[ \\t]*(?<value>.*?)[ \\t]*$`, "gmu"))];

  return matches.at(-1)?.groups?.value?.trim().replaceAll(/^["']|["']$/gu, "") || "";
};

const boolConfig = function boolConfig(value) {
  return String(value || "").trim().toLowerCase() === "true";
};

const configYamlPath = function configYamlPath(root, skill, configJson) {
  if (configJson?.config_path) {
    const direct = path.resolve(root, configJson.config_path);

    if (fs.existsSync(direct)) {
      return direct;
    }
  }

  const workDir = path.join(root, ".agents/skillopt-work", skill, "configs");

  return [
    "agent-skills.hybrid-codex-target.yaml",
    "agent-skills.native-provider.yaml",
    "agent-skills.codex-cli-all.yaml",
  ]
    .map((file) => path.join(workDir, file))
    .find((file) => fs.existsSync(file));
};

export const runConfiguration = function runConfiguration(root, skill, runDir) {
  const configJson = readJson(path.join(runDir, "config.json"));
  const configPath = configYamlPath(root, skill, configJson);
  const configYaml = configPath ? readText(configPath) : "";

  return {
    configPath,
    useSlowUpdate: boolConfig(configJson?.use_slow_update ?? extractConfigValue(configYaml, "use_slow_update")),
    useMetaSkill: boolConfig(configJson?.use_meta_skill ?? extractConfigValue(configYaml, "use_meta_skill")),
  };
};
