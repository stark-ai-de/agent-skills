import assert from "node:assert/strict";
import {
  pluginRegistryPath,
  pluginSourcePath,
  pluginSourcePointers,
} from "../lib/plugin-source-path.mjs";
import { readPluginSource, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";

const family = "stark-ai-developer";
const legacy = pluginSourcePath(() => undefined, family);
const pointers = pluginSourcePointers(readPluginSourceFile(process.cwd()));
const target = "plugin-sources/stark-ai-developer/repointed.json";
const source = JSON.stringify({ pluginId: family });
const registry = JSON.stringify({ sources: { ...pointers, [family]: target } });
const read = (file) => ({ [pluginRegistryPath]: registry, [target]: source })[file];

assert.equal(readPluginSource(read, family).descriptor, target);
assert.notEqual(legacy, target);
assert.throws(
  () => readPluginSource((file) => (file === pluginRegistryPath ? registry : undefined), family),
  /Missing plugin source/u,
);
assert.throws(
  () => pluginSourcePath(() => '{"sources":{}}', family),
  /Invalid plugin source registry/u,
);
assert.throws(() => pluginSourcePath(() => "invalid", family), SyntaxError);
assert.throws(
  () =>
    pluginSourcePath(
      () => JSON.stringify({ sources: { ...pointers, [family]: "../bad.json" } }),
      family,
    ),
  /Invalid plugin source registry/u,
);
assert.throws(
  () => readPluginSource((file) => (file === target ? '{"name":"wrong"}' : read(file)), family),
  /owner/u,
);
