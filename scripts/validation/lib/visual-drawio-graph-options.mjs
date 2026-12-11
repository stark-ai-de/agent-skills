const allowedOptions = new Set([
  "ids",
  "component_ids",
  "component_labels",
  "group_ids",
  "group_labels",
  "group_memberships",
  "exact_groups",
  "native_ids",
  "exact_native_ids",
  "edges",
  "edge_bindings",
  "exact_components",
  "exact_edges",
  "not_edges",
  "edge_roles",
  "profile_styles",
  "links",
  "page",
]);

export const parseGraphOptions = function parseGraphOptions(parts) {
  const options = new Map();

  for (const part of parts) {
    const match = /^(?<name>[a-z_]+)=(?<value>.+)$/u.exec(part);

    if (!match || !allowedOptions.has(match.groups.name)) {
      throw new Error(`drawio_graph has invalid option ${JSON.stringify(part)}`);
    }

    const { name, value } = match.groups;

    if (options.has(name)) {
      throw new Error(`drawio_graph repeats option ${name}`);
    }

    options.set(name, value);
  }

  if (
    ![
      "ids",
      "component_ids",
      "component_labels",
      "group_ids",
      "group_labels",
      "group_memberships",
      "native_ids",
      "edges",
      "edge_bindings",
      "not_edges",
      "edge_roles",
      "profile_styles",
      "links",
    ].some((name) => options.has(name))
  ) {
    throw new Error(
      "drawio_graph requires ids=..., component_ids=..., component_labels=..., group_ids=..., group_labels=..., group_memberships=..., native_ids=..., edges=..., edge_bindings=..., not_edges=..., edge_roles=..., profile_styles=..., or links=...",
    );
  }

  return options;
};

export const parseGraphPage = function parseGraphPage(options) {
  if (!options.has("page")) {
    return null;
  }

  const encoded = options.get("page");

  if (encoded.length > 384 || !/^(?:[A-Za-z0-9_.:-]|%[0-9A-Fa-f]{2})+$/u.test(encoded)) {
    throw new Error("drawio_graph has an invalid page");
  }

  let pageName;

  try {
    pageName = decodeURIComponent(encoded);
  } catch (error) {
    throw new Error("drawio_graph has an invalid page", { cause: error });
  }

  if (
    !pageName ||
    pageName.length > 128 ||
    [...pageName].some((char) => char.codePointAt(0) < 32)
  ) {
    throw new Error("drawio_graph has an invalid page");
  }

  return pageName;
};

const exactMappings = [
  ["exactComponents", "exact_components", "componentIds", "component_ids"],
  ["exactGroups", "exact_groups", "groupIds", "group_ids"],
  ["exactNativeIds", "exact_native_ids", "nativeIds", "native_ids"],
  ["exactEdges", "exact_edges", "edges", "edges"],
];

export const parseExactGraphOptions = function parseExactGraphOptions(options, values) {
  const exact = {};

  for (const [resultKey, option] of exactMappings) {
    const enabled = options.has(option);

    if (enabled && options.get(option) !== "1") {
      throw new Error(`drawio_graph ${option} must equal 1`);
    }

    exact[resultKey] = enabled;
  }

  for (const [resultKey, option, valueKey, source] of exactMappings) {
    if (exact[resultKey] && values[valueKey].length === 0) {
      throw new Error(`drawio_graph ${option}=1 requires ${source}=...`);
    }
  }

  return exact;
};
