import Ajv2020 from "ajv/dist/2020.js";
import { skillVisibility } from "../lib/skill-metadata.mjs";

const isString = new Ajv2020().compile({ type: "string" });

export const validateMetadataVisibility = (metadata, skillRoot, { errors, rel }) => {
  const visibility = skillVisibility(metadata);

  if (visibility === null) {
    errors.push(`${rel}: metadata must be a mapping with an optional boolean internal flag`);
  } else if (skillRoot.requireInternalMetadata && visibility !== "internal") {
    errors.push(`${rel}: incubator skills must set metadata.internal: true`);
  } else if (skillRoot.label === "public catalog" && visibility !== "public") {
    errors.push(`${rel}: public skills must not set metadata.internal: true`);
  }
};

export const validateMetadataCategory = function validateMetadataCategory(fields, context) {
  const { metadata, metadataCategory } = fields;
  const { category, errors, rel } = context;

  if (metadata.category !== undefined && !isString(metadata.category)) {
    errors.push(`${rel}: metadata.category must be a string`);
  }

  if (metadataCategory !== undefined && metadataCategory !== category) {
    errors.push(
      `${rel}: metadata.category "${metadataCategory}" must match path-derived category "${category}"`,
    );
  }
};

export const validateName = function validateName(fields, parent, context) {
  const { name } = fields;
  const { errors, namePattern, projectLocalOnlySkillNames, rel } = context;

  if (name && name !== parent) {
    errors.push(`${rel}: frontmatter name "${name}" must match parent folder "${parent}"`);
  }

  if (!name) {
    return;
  }

  if (name.length > 64) {
    errors.push(`${rel}: name exceeds 64 characters`);
  }

  if (!namePattern.test(name)) {
    errors.push(`${rel}: invalid skill name; use lowercase letters, numbers, and single hyphens`);
  }

  if (projectLocalOnlySkillNames.has(name)) {
    errors.push(
      `${rel}: "${name}" is an upstream helper skill; install it project-locally with npx skills instead of publishing it from this repo`,
    );
  }
};

export const validateVersion = function validateVersion(metadataVersion, skillRoot, context) {
  const { errors, rel, semverPattern } = context;

  if (skillRoot.label === "public catalog") {
    if (!metadataVersion) {
      errors.push(`${rel}: public skills must set metadata.version`);
    } else if (!semverPattern.test(metadataVersion)) {
      errors.push(`${rel}: metadata.version must use x.y.z semver`);
    }
  }
};
