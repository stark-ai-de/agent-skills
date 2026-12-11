import fs from "node:fs";
import path from "node:path";
import { load } from "js-yaml";
import Ajv2020 from "ajv/dist/2020.js";
import { containsKnownSkillInvocationToken } from "./skill-invocation-token.mjs";

const ajv = new Ajv2020();
const isMapping = ajv.compile({ type: "object" });
const isString = ajv.compile({ type: "string" });
const isBoolean = ajv.compile({ type: "boolean" });

const supportedInterfaceKeys = new Set([
  "display_name",
  "short_description",
  "icon_small",
  "icon_large",
  "brand_color",
  "default_prompt",
]);

const supportedPolicyKeys = new Set(["products", "allow_implicit_invocation"]);

const validProducts = ajv.compile({
  type: "array",
  minItems: 1,
  uniqueItems: true,
  items: { enum: ["CHAT", "CODEX"] },
});

const readMetadata = function readMetadata(file, rel, skillRoot, { category, errors }) {
  if (!fs.existsSync(file)) {
    if (skillRoot.openAiMetadataCategories?.has(category)) {
      errors.push(`${rel}: ${skillRoot.label} ${category} skills must include agents/openai.yaml`);
    }

    return;
  }

  let data;

  try {
    data = load(fs.readFileSync(file, "utf-8"));
  } catch (error) {
    errors.push(`${rel}: invalid YAML: ${error.message}`);

    return;
  }

  if (!isMapping(data)) {
    errors.push(`${rel}: YAML document must be a mapping`);

    return;
  }

  return data;
};

const validateInterfaceFields = function validateInterfaceFields(block, rel, errors) {
  const displayName = block.display_name;
  const shortDescription = block.short_description;

  if (!isString(displayName) || !displayName.trim()) {
    errors.push(`${rel}: interface.display_name must be a non-empty string`);
  }

  if (!isString(shortDescription)) {
    errors.push(`${rel}: interface.short_description must be a string`);
  } else if (shortDescription.length < 25 || shortDescription.length > 64) {
    errors.push(`${rel}: interface.short_description must be 25-64 characters`);
  }
};

const validateInterface = function validateInterface(block, rel, errors, controls) {
  if (!isMapping(block)) {
    errors.push(`${rel}: interface must be a mapping`);

    return "";
  }

  for (const key of Object.keys(block)) {
    if (!supportedInterfaceKeys.has(key)) {
      errors.push(`${rel}: unsupported interface key "${key}"`);
    }
  }

  validateInterfaceFields(block, rel, errors);
  const defaultPrompt = isString(block.default_prompt) ? block.default_prompt : "";

  if (!defaultPrompt.trim()) {
    errors.push(`${rel}: interface.default_prompt must be a non-empty string`);

    return defaultPrompt;
  }

  const normalizedPrompt = defaultPrompt.replaceAll(/\s+/gu, " ");

  for (const [label, pattern] of controls) {
    if (pattern.test(normalizedPrompt)) {
      errors.push(`${rel}: interface.default_prompt must not require or name a ${label}`);
    }
  }

  return defaultPrompt;
};

const validatePolicy = function validatePolicy(policy, rel, errors) {
  if (!isMapping(policy)) {
    errors.push(`${rel}: policy must be a mapping`);

    return;
  }

  for (const key of Object.keys(policy)) {
    if (!supportedPolicyKeys.has(key)) {
      errors.push(`${rel}: unsupported policy key "${key}"`);
    }
  }

  if (!isBoolean(policy.allow_implicit_invocation)) {
    errors.push(`${rel}: policy.allow_implicit_invocation must be a boolean`);
  }

  if (policy.products !== undefined && !validProducts(policy.products)) {
    errors.push(`${rel}: policy.products must contain unique CHAT/CODEX values`);
  }
};

const hasChat = function hasChat(policy) {
  return isMapping(policy) && Array.isArray(policy.products) && policy.products.includes("CHAT");
};

const validatePrompt = function validatePrompt(prompt, name, policy, context) {
  const { rel, errors, knownSkillInvocationNames } = context;

  if (!prompt.trim()) {
    return;
  }

  if (hasChat(policy)) {
    if (/^\s*\/plan\b/u.test(prompt)) {
      errors.push(`${rel}: Chat-enabled interface.default_prompt must not start with /plan`);
    }

    if (containsKnownSkillInvocationToken(prompt, knownSkillInvocationNames)) {
      errors.push(`${rel}: Chat-enabled interface.default_prompt must not mention a $skill`);
    }
  } else if (name && !prompt.includes(`$${name}`)) {
    errors.push(`${rel}: interface.default_prompt must mention $${name}`);
  }
};

const validateDependencies = function validateDependencies(dependencies, rel, errors) {
  if (dependencies === undefined) {
    return;
  }

  if (!isMapping(dependencies)) {
    errors.push(`${rel}: dependencies must be a mapping`);

    return;
  }

  if (!Array.isArray(dependencies.tools)) {
    errors.push(`${rel}: dependencies.tools must be an array`);
  }

  for (const key of Object.keys(dependencies)) {
    if (key !== "tools") {
      errors.push(`${rel}: unsupported dependency key "${key}"`);
    }
  }
};

export const validateOpenAiMetadata = function validateOpenAiMetadata(
  file,
  name,
  skillRoot,
  context,
) {
  const { category, controls, errors, knownSkillInvocationNames, root } = context;
  const metadataFile = path.join(path.dirname(file), "agents", "openai.yaml");
  const rel = path.relative(root, metadataFile);
  const data = readMetadata(metadataFile, rel, skillRoot, { category, errors });

  if (!data) {
    return;
  }

  for (const key of Object.keys(data)) {
    if (!["interface", "policy", "dependencies"].includes(key)) {
      errors.push(`${rel}: unsupported top-level key "${key}"`);
    }
  }

  const prompt = validateInterface(data.interface, rel, errors, controls);
  validatePolicy(data.policy, rel, errors);
  validatePrompt(prompt, name, data.policy, { rel, errors, knownSkillInvocationNames });
  validateDependencies(data.dependencies, rel, errors);

  if (JSON.stringify(data).includes("Narrow trigger")) {
    errors.push(`${rel}: "Narrow trigger" is not a supported policy value`);
  }
};
