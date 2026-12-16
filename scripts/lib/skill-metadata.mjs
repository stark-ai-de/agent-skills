import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { load as parseYaml } from "js-yaml";

const FRONTMATTER_PATTERN = /^---\s*\r?\n(?<yaml>[\s\S]*?)\r?\n---(?:\r?\n|$)/u;
const isMetadataMapping = new Ajv2020().compile({ type: "object" });

export const skillVisibility = (metadata) => {
  if (metadata !== undefined && !isMetadataMapping(metadata)) {
    return null;
  }

  const internal = metadata?.internal;

  if (internal === true || internal === "true") {
    return "internal";
  }

  return [undefined, false, "false"].includes(internal) ? "public" : null;
};

export const readSkillMetadata = (skillRoot) => {
  const content = fs.readFileSync(path.join(skillRoot, "SKILL.md"), "utf-8");
  const frontmatter = content.match(FRONTMATTER_PATTERN);

  if (!frontmatter) {
    throw new Error("SKILL.md is missing YAML frontmatter");
  }

  const metadata = parseYaml(frontmatter.groups.yaml);

  if (!isMetadataMapping(metadata)) {
    throw new Error("SKILL.md frontmatter must be a mapping");
  }

  return metadata;
};
