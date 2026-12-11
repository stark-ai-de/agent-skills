import fs from "node:fs";
import path from "node:path";
import { assertPluginSourceOwner, pluginSourcePath } from "./plugin-source-path.mjs";

export const readPluginSourceFile = (root) => (relative) => {
  try {
    return fs.readFileSync(path.join(root, relative), "utf-8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
};

export const readPluginSource = (read, family) => {
  const descriptor = pluginSourcePath(read, family);
  const raw = read(descriptor);

  if (raw === undefined) {
    throw new Error(`Missing plugin source: ${descriptor}`);
  }

  const source = JSON.parse(raw);
  assertPluginSourceOwner(source, family);

  return { descriptor, source };
};

export const focusDescriptorPath = (root) =>
  pluginSourcePath(readPluginSourceFile(root), "stark-ai-focus");

export const developerDescriptorPath = (root) =>
  pluginSourcePath(readPluginSourceFile(root), "stark-ai-developer");

export const descriptorSchemaPath = (descriptor) =>
  descriptor.endsWith(".source.json")
    ? descriptor.replace(/\.json$/u, ".schema.json")
    : path.posix.join(path.posix.dirname(descriptor), "source.schema.json");
