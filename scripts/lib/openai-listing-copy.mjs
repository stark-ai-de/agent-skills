const isText = (value) => Object(value) !== value && String(value) === value;

const checkCategory = (plugin, loadCategories, errors) => {
  try {
    if (!loadCategories().has(plugin.category)) {
      errors.push(`listing.plugin.category is unsupported: ${plugin.category}`);
    }
  } catch (error) {
    errors.push(error.message);
  }
};

const checkStarterPrompts = (plugin, errors) => {
  if (
    !Array.isArray(plugin.starterPrompts) ||
    plugin.starterPrompts.length > 3 ||
    new Set(plugin.starterPrompts).size !== plugin.starterPrompts.length ||
    plugin.starterPrompts.some(
      (prompt) =>
        !isText(prompt) || prompt.length > 128 || prompt.includes("\n") || prompt.includes("@"),
    )
  ) {
    errors.push(
      "listing.plugin.starterPrompts must contain at most three unique one-line prompts of at most 128 characters",
    );
  }
};

const checkCollections = (plugin, errors) => {
  if (
    !Array.isArray(plugin.capabilities) ||
    plugin.capabilities.length > 20 ||
    plugin.capabilities.some((capability) => !isText(capability) || capability.length > 120)
  ) {
    errors.push(
      "listing.plugin.capabilities must contain at most 20 strings of at most 120 characters",
    );
  }

  checkStarterPrompts(plugin, errors);
};

export const checkListingCopy = (plugin, loadCategories, errors) => {
  for (const [key, limit] of [
    ["displayName", 30],
    ["shortDescription", 30],
    ["longDescription", 4000],
    ["developerName", 80],
  ]) {
    const value = plugin[key];

    if (!isText(value) || value.length > limit) {
      errors.push(`listing.plugin.${key} must be at most ${limit} characters`);
    }
  }

  checkCategory(plugin, loadCategories, errors);
  checkCollections(plugin, errors);

  if (isText(plugin.longDescription) && plugin.longDescription.length > 1024) {
    errors.push("listing.plugin.longDescription exceeds the top-level description limit");
  }
};
