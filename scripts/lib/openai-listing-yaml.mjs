const ALLOWED_INTERFACE_KEYS = new Set([
  "display_name",
  "short_description",
  "icon_small",
  "icon_large",
  "brand_color",
  "default_prompt",
]);

const ALLOWED_POLICY_KEYS = new Set(["products", "allow_implicit_invocation"]);

const isText = (value) => Object(value) !== value && String(value) === value;

const checkKeys = (section, allowed, label, errors) => {
  for (const key of Object.keys(section)) {
    if (!allowed.has(key)) {
      errors.push(`${label} has unsupported key ${key}`);
    }
  }
};

const validSummary = (value) => isText(value) && value.length >= 25 && value.length <= 64;

const checkInterface = (value, label, isMapping, errors) => {
  if (!isMapping(value)) {
    errors.push(`${label} must be a mapping`);

    return;
  }

  checkKeys(value, ALLOWED_INTERFACE_KEYS, label, errors);
  const { display_name: displayName, short_description: summary, default_prompt: prompt } = value;

  if (!isText(displayName) || !displayName.trim()) {
    errors.push(`${label}.display_name is required`);
  }

  if (!validSummary(summary)) {
    errors.push(`${label}.short_description must be 25-64 characters`);
  }

  if (!isText(prompt) || !prompt.trim()) {
    errors.push(`${label}.default_prompt is required`);
  }
};

const validProducts = (products) =>
  Array.isArray(products) &&
  products.length > 0 &&
  products.every((product) => ["CHAT", "CODEX"].includes(product)) &&
  new Set(products).size === products.length;

const checkPolicy = (value, label, isMapping, errors) => {
  if (!isMapping(value)) {
    errors.push(`${label} must be a mapping`);

    return;
  }

  checkKeys(value, ALLOWED_POLICY_KEYS, label, errors);

  if (!validProducts(value.products)) {
    errors.push(`${label}.products must contain unique CHAT/CODEX values`);
  }

  if (![true, false].includes(value.allow_implicit_invocation)) {
    errors.push(`${label}.allow_implicit_invocation must be boolean`);
  }
};

const dependencyKeys = new Set(["tools"]);

const checkDependencies = (value, label, isMapping, errors) => {
  const mapping = isMapping(value);

  if (!mapping || !Array.isArray(value.tools)) {
    errors.push(`${label}.tools must be an array`);
  }

  if (mapping) {
    checkKeys(value, dependencyKeys, label, errors);
  }
};

export const checkYamlSections = (metadata, label, isMapping, errors) => {
  checkInterface(metadata.interface, `${label} interface`, isMapping, errors);
  checkPolicy(metadata.policy, `${label} policy`, isMapping, errors);

  if (metadata.dependencies !== undefined) {
    checkDependencies(metadata.dependencies, `${label} dependencies`, isMapping, errors);
  }
};
