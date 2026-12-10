import { walk } from "./file-inputs.mjs";
import fs from "node:fs";
import path from "node:path";
import { sha256 } from "./readiness-adapter-manifest.mjs";
import { splitFrontmatter } from "./promotion-frontmatter.mjs";

export const parseFrontmatter = (text) => {
  const match = /^---\n(?<fields>[\s\S]*?)\n---\n?/u.exec(text);

  if (!match) {
    return null;
  }

  const fields = {};

  for (const line of match.groups.fields.split("\n")) {
    const separator = line.indexOf(":");

    if (separator === -1) {
      continue;
    }

    fields[line.slice(0, separator).trim()] = line
      .slice(separator + 1)
      .trim()
      .replaceAll(/^["']|["']$/gu, "");
  }

  return fields;
};

export const findCodexExec = function findCodexExec(skillOptPath, excludedNames) {
  const files = walk(
    skillOptPath,
    (file) => /\.(?:py|ya?ml|md|toml|json)$/u.test(file),
    excludedNames,
  ).slice(0, 3000);

  for (const file of files) {
    const text = fs.readFileSync(file, "utf-8");

    if (text.includes("codex_exec")) {
      return path.relative(skillOptPath, file).replaceAll("\\", "/");
    }
  }

  return null;
};

export const initialSkillBlockers = function initialSkillBlockers(root, skillName, skillPath) {
  const workDir = path.join(root, ".agents/skillopt-work", skillName);
  const currentSkill = fs.readFileSync(skillPath, "utf-8");
  const expectedHash = `sha256:${sha256(currentSkill)}`;
  const hashPath = path.join(workDir, "initial/initial-skill.sha256");
  const bodyPath = path.join(workDir, "initial/skill-body.md");
  const recordedHash = fs.existsSync(hashPath) ? fs.readFileSync(hashPath, "utf-8").trim() : "";
  const blockers = [];

  if (recordedHash !== expectedHash) {
    blockers.push("initial skill checksum is stale or missing");
  }

  const recordedBody = fs.existsSync(bodyPath) ? fs.readFileSync(bodyPath, "utf-8") : null;

  if (recordedBody !== splitFrontmatter(currentSkill).body.trimStart()) {
    blockers.push("initial skill body is stale or missing");
  }

  return blockers;
};
