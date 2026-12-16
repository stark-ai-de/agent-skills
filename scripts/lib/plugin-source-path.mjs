export const pluginRegistryPath = "plugin-sources/registry.json";

const legacyPaths = {
  "stark-ai-developer": "plugins/stark-ai-developer.source.json",
  "stark-ai-focus": "plugins/stark-ai-focus.source.json",
  "stark-ai-ads": "plugins/stark-ai-ads.source.json",
};

const validPointer = (value) =>
  Object.prototype.toString.call(value) === "[object String]" &&
  /^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*\.json$/u.test(value) &&
  !value.split("/").some((segment) => segment === "." || segment === "..") &&
  value !== pluginRegistryPath;

const object = (value) => Object.prototype.toString.call(value) === "[object Object]";

export const pluginSourcePointers = (read) => {
  const raw = read(pluginRegistryPath);

  if (raw === undefined) {
    return { ...legacyPaths };
  }

  const registry = JSON.parse(raw);
  const sources = registry?.sources;

  if (
    !object(sources) ||
    Object.keys(registry).length !== 1 ||
    Object.keys(sources).length !== Object.keys(legacyPaths).length ||
    !Object.keys(legacyPaths).every((family) => validPointer(sources[family])) ||
    new Set(Object.values(sources)).size !== Object.keys(legacyPaths).length
  ) {
    throw new Error(`Invalid plugin source registry: ${pluginRegistryPath}`);
  }

  return sources;
};

export const pluginSourcePath = (read, family) => {
  const pointers = pluginSourcePointers(read);

  if (!Object.hasOwn(pointers, family)) {
    throw new Error(`Unknown plugin source family: ${family}`);
  }

  return pointers[family];
};

export const pluginSourceOwnershipErrors = (read) =>
  Object.entries(pluginSourcePointers(read)).flatMap(([family, selected]) =>
    [legacyPaths[family], `plugin-sources/${family}/source.json`].flatMap((candidate) =>
      candidate !== selected && read(candidate) !== undefined
        ? [`Competing plugin source for ${family}: selected ${selected}; unexpected ${candidate}`]
        : [],
    ),
  );

export const assertPluginSourceOwner = (source, family) => {
  if ((source?.pluginId ?? source?.name) !== family) {
    throw new Error(`Plugin source owner does not match ${family}`);
  }
};
