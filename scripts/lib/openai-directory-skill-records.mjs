import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";

const FRONTMATTER_PATTERN = /^---\s*\r?\n(?<yaml>[\s\S]*?)\r?\n---(?:\r?\n|$)/u;

export const asString = function asString(value) {
  return Object(value) !== value && String(value) === value ? value : undefined;
};

export const readSkillDescription = function readSkillDescription(skillRoot) {
  const skillFile = path.join(skillRoot, "SKILL.md");
  const content = fs.readFileSync(skillFile, "utf-8");
  const frontmatter = content.match(FRONTMATTER_PATTERN);

  if (!frontmatter) {
    throw new Error("SKILL.md is missing YAML frontmatter");
  }

  const metadata = parseYaml(frontmatter.groups.yaml);

  if (!metadata || Object(metadata) !== metadata || Array.isArray(metadata)) {
    throw new Error("SKILL.md frontmatter must be a mapping");
  }

  if (!asString(metadata.description)?.trim()) {
    throw new Error("SKILL.md frontmatter description is missing");
  }

  return metadata.description;
};

export const readSkillInterface = function readSkillInterface(skillRoot) {
  const metadataPath = path.join(skillRoot, "agents", "openai.yaml");
  const metadata = parseYaml(fs.readFileSync(metadataPath, "utf-8"));

  if (!metadata || Object(metadata) !== metadata || Array.isArray(metadata)) {
    throw new Error("agents/openai.yaml must be a mapping");
  }

  return {
    displayName: asString(metadata.interface?.display_name),
    shortDescription: asString(metadata.interface?.short_description),
    defaultPrompt: asString(metadata.interface?.default_prompt),
  };
};

export const sortSkillRecords = function sortSkillRecords(records) {
  return [...records].toSorted((left, right) => {
    const leftName = left.name ?? "";
    const rightName = right.name ?? "";

    if (leftName === rightName) {
      return 0;
    }

    return leftName < rightName ? -1 : 1;
  });
};
