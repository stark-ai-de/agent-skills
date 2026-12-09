import fs from "node:fs";
import path from "node:path";
import { load as parseYaml } from "js-yaml";

const FRONTMATTER_PATTERN = /^---\s*\r?\n(?<yaml>[\s\S]*?)\r?\n---(?:\r?\n|$)/u;

const isMapping = (value) => value !== null && Object(value) === value && !Array.isArray(value);

export const readSkillName = function readSkillName(skillPath) {
  const skillFile = path.join(skillPath, "SKILL.md");
  const content = fs.readFileSync(skillFile, "utf-8");
  const frontmatter = content.match(FRONTMATTER_PATTERN);

  if (!frontmatter) {
    throw new Error("SKILL.md is missing YAML frontmatter");
  }

  const metadata = parseYaml(frontmatter.groups.yaml);

  if (!isMapping(metadata)) {
    throw new Error("SKILL.md frontmatter must be a mapping");
  }

  return metadata.name;
};

export const readOpenAiRouting = function readOpenAiRouting(skillPath) {
  const metadataPath = path.join(skillPath, "agents", "openai.yaml");

  if (!fs.existsSync(metadataPath)) {
    return { metadataPath, metadata: null };
  }

  const metadata = parseYaml(fs.readFileSync(metadataPath, "utf-8"));

  if (!isMapping(metadata)) {
    throw new Error("agents/openai.yaml must be a mapping");
  }

  return { metadataPath, metadata };
};

const validProducts = (products, allowed) =>
  Array.isArray(products) &&
  products.length > 0 &&
  products.every((product) => allowed.has(product)) &&
  new Set(products).size === products.length;

const checkPolicy = (policy, errors, label, productsAllowed) => {
  if (!isMapping(policy)) {
    errors.push(`${label} policy must be a mapping`);

    return;
  }

  if (!validProducts(policy.products, productsAllowed)) {
    errors.push(`${label} policy.products must contain unique CHAT/CODEX values`);
  }

  const implicit = policy.allow_implicit_invocation;

  if (implicit !== undefined && ![true, false].includes(implicit)) {
    errors.push(`${label} policy.allow_implicit_invocation must be boolean`);
  }
};

export const validateOpenAiRouting = (metadata, errors, label, allowedProducts) => {
  if (!metadata) {
    errors.push(`${label} is required for bundled skills`);

    return;
  }

  if (Object.hasOwn(metadata, "Narrow trigger")) {
    errors.push(`${label} contains unsupported key "Narrow trigger"`);
  }

  if (metadata.policy === undefined) {
    errors.push(`${label} policy is required`);

    return;
  }

  checkPolicy(metadata.policy, errors, label, allowedProducts);
};
