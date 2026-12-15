import {
  validateMetadataCategory,
  validateName,
  validateVersion,
} from "./skill-identity-validation.mjs";
import fs from "node:fs";
import path from "node:path";
import { load } from "js-yaml";
import Ajv2020 from "ajv/dist/2020.js";
import { validateOpenAiMetadata } from "./openai-metadata-validation.mjs";

const ajv = new Ajv2020();
const isMapping = ajv.compile({ type: "object" });
const isString = ajv.compile({ type: "string" });

const parseFrontmatter = function parseFrontmatter(file, { root, errors }) {
  const text = fs.readFileSync(file, "utf-8");
  const match = text.match(/^---\n(?<frontmatter>[\s\S]*?)\n---/u);

  if (!match) {
    errors.push(`${path.relative(root, file)}: missing YAML frontmatter`);

    return { text, data: null };
  }

  let data;

  try {
    data = load(match[1]);
  } catch (error) {
    errors.push(`${path.relative(root, file)}: invalid YAML frontmatter: ${error.message}`);

    return { text, data: null };
  }

  if (!isMapping(data)) {
    errors.push(`${path.relative(root, file)}: YAML frontmatter must be a mapping`);

    return { text, data: null };
  }

  return { text, data };
};

const validateRequiredFields = function validateRequiredFields(fields, context) {
  const { name, description, compatibility, data } = fields;
  const { errors, rel } = context;

  if (!name) {
    errors.push(`${rel}: missing string frontmatter name`);
  }

  if (!description) {
    errors.push(`${rel}: missing string frontmatter description`);
  }

  if (data.compatibility !== undefined && !compatibility) {
    errors.push(`${rel}: compatibility must be a string`);
  }
};

const validateDescription = function validateDescription(description, { errors, rel, warnings }) {
  if (!description) {
    return;
  }

  if (description.length > 1024) {
    errors.push(`${rel}: description exceeds 1024 characters`);
  }

  if (description.length < 80) {
    warnings.push(`${rel}: description is short; include trigger words and scope`);
  }

  if (description.length > 500) {
    warnings.push(`${rel}: description is long; front-load trigger words`);
  }

  if (!/\b(?:use when|when the user|trigger|asks?|mentions?)\b/iu.test(description)) {
    warnings.push(`${rel}: description should say when to use the skill`);
  }
};

const validateMetadataPolicy = function validateMetadataPolicy(fields, skillRoot, context) {
  const { compatibility, metadata, metadataVersion, text } = fields;
  const { errors, rel } = context;

  if (compatibility && compatibility.length > 500) {
    errors.push(`${rel}: compatibility exceeds 500 characters`);
  }

  if (!text.startsWith("---\n")) {
    errors.push(`${rel}: SKILL.md must start with frontmatter`);
  }

  if (
    skillRoot.requireInternalMetadata &&
    metadata.internal !== true &&
    metadata.internal !== "true"
  ) {
    errors.push(`${rel}: incubator skills must set metadata.internal: true`);
  }

  validateVersion(metadataVersion, skillRoot, context);
};

const validateBody = function validateBody(text, { errors, rel, requiredSkillSections, warnings }) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n?/u, "");
  const lineCount = text.split("\n").length;

  const headings = new Set(
    [...body.matchAll(/^##\s+(?<heading>.+)$/gmu)].map((match) => match[1].trim()),
  );

  for (const section of requiredSkillSections) {
    if (!headings.has(section)) {
      errors.push(`${rel}: missing required section "${section}"`);
    }
  }

  if (body.length < 500) {
    warnings.push(`${rel}: body seems very short; ensure workflow and output format exist`);
  }

  if (body.length > 16_000) {
    warnings.push(`${rel}: body is large; move long material to references/`);
  }

  if (lineCount > 500) {
    warnings.push(`${rel}: SKILL.md is over 500 lines; move detail to references/`);
  }

  if (/read all references/iu.test(body)) {
    errors.push(`${rel}: do not tell agents to read all references by default`);
  }
};

export const validateSkillFile = function validateSkillFile(file, skillRoot, context) {
  const { root, errors } = context;
  const { text, data } = parseFrontmatter(file, context);
  const rel = path.relative(root, file);

  if (!data) {
    return null;
  }

  const parent = path.basename(path.dirname(file));
  const [category] = path.relative(skillRoot.dir, path.dirname(file)).split(path.sep);
  const metadata = isMapping(data.metadata) ? data.metadata : {};

  const fields = {
    compatibility: isString(data.compatibility) ? data.compatibility : undefined,
    data,
    description: isString(data.description) ? data.description : undefined,
    metadata,
    metadataCategory: isString(metadata.category) ? metadata.category : undefined,
    metadataVersion: isString(metadata.version) ? metadata.version : undefined,
    name: isString(data.name) ? data.name : undefined,
    text,
  };

  const { name, description } = fields;

  const localContext = { ...context, category, rel };

  validateRequiredFields(fields, localContext);
  validateMetadataCategory(fields, localContext);
  validateName(fields, parent, localContext);
  validateDescription(description, localContext);
  validateMetadataPolicy(fields, skillRoot, localContext);
  validateBody(text, localContext);
  validateOpenAiMetadata(file, name, skillRoot, {
    category,
    controls: context.foreignOpenAiPromptControls,
    errors,
    knownSkillInvocationNames: context.knownSkillInvocationNames,
    root,
  });

  return { category, description, metadata, name, rel };
};
