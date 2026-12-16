import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { readPluginSourceRevision } from "../lib/plugin-source-revision.mjs";
import { validateAdsPluginSource } from "../plugin/ads-plugin-source.mjs";
import { buildFocusEntries } from "../plugin/package-focus-plugin.mjs";
import { committedEntries } from "../lib/optional-release-products.mjs";
import assert from "node:assert/strict";
import {
  pluginRegistryPath,
  pluginSourcePath,
  pluginSourcePointers,
} from "../lib/plugin-source-path.mjs";
import { readPluginSource, readPluginSourceFile } from "../lib/plugin-source-reader.mjs";

const family = "stark-ai-developer";
const legacy = pluginSourcePath(() => ({}).absent, family);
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

const ownershipFixture = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-source-ownership-"));

const writeOwnershipFile = (file, content) => {
  const absolute = path.join(ownershipFixture, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, content);
};

try {
  writeOwnershipFile(pluginRegistryPath, JSON.stringify({ sources: pointers }));

  for (const [product, descriptor] of Object.entries(pointers)) {
    const body = JSON.stringify({ name: product, version: "0.1.10" });
    writeOwnershipFile(descriptor, body);
    assert.equal(
      readPluginSource(readPluginSourceFile(ownershipFixture), product).descriptor,
      descriptor,
    );
    const oldDescriptor = `plugins/${product}.source.json`;

    for (const duplicate of [body, JSON.stringify({ name: product, version: "0.1.9" }), "null"]) {
      writeOwnershipFile(oldDescriptor, duplicate);
      assert.throws(
        () => readPluginSourceFile(ownershipFixture),
        {
          message: `Competing plugin source for ${product}: selected ${descriptor}; unexpected ${oldDescriptor}`,
        },
        `Current sources must reject competing ${oldDescriptor}`,
      );
    }

    fs.rmSync(path.join(ownershipFixture, oldDescriptor));
  }

  const product = "stark-ai-focus";
  const previous = pointers[product];
  const replacement = "plugin-sources/stark-ai-focus/moved.json";
  writeOwnershipFile(replacement, JSON.stringify({ name: product }));
  writeOwnershipFile(
    pluginRegistryPath,
    JSON.stringify({ sources: { ...pointers, [product]: replacement } }),
  );
  assert.throws(() => readPluginSourceFile(ownershipFixture), {
    message: `Competing plugin source for ${product}: selected ${replacement}; unexpected ${previous}`,
  });
  fs.rmSync(path.join(ownershipFixture, previous));
  assert.equal(
    readPluginSource(readPluginSourceFile(ownershipFixture), product).descriptor,
    replacement,
  );

  fs.rmSync(path.join(ownershipFixture, pluginRegistryPath));

  for (const descriptor of [...Object.values(pointers), replacement]) {
    fs.rmSync(path.join(ownershipFixture, descriptor), { force: true });
  }

  const legacyOnly = `plugins/${product}.source.json`;
  writeOwnershipFile(legacyOnly, JSON.stringify({ name: product }));
  assert.equal(
    readPluginSource(readPluginSourceFile(ownershipFixture), product).descriptor,
    legacyOnly,
  );
} finally {
  fs.rmSync(ownershipFixture, { force: true, recursive: true });
}

const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "plugin-source-revisions-"));

const git = (...args) =>
  execFileSync("git", args, {
    cwd: fixture,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

const write = (file, content) => {
  const absolute = path.join(fixture, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, content);
};

const commit = (message) => {
  git("add", "--", ".");
  git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "commit", "-m", message);

  return git("rev-parse", "HEAD");
};

try {
  git("init", "--quiet");
  write(legacy, source);
  write(target, source);
  const old = commit("Legacy descriptor with an unused alternative");
  write(pluginRegistryPath, registry);
  const moved = commit("Repoint registry only");
  assert.equal(git("diff", "--name-only", old, moved), pluginRegistryPath);
  assert.equal(readPluginSourceRevision(fixture, old, family).descriptor, legacy);
  assert.equal(readPluginSourceRevision(fixture, moved, family).descriptor, target);
  write(pluginRegistryPath, '{"sources":{}}');
  const invalid = commit("Invalid registry");
  assert.throws(
    () => readPluginSourceRevision(fixture, invalid, family),
    /Invalid plugin source registry/u,
  );
  fs.rmSync(path.join(fixture, pluginRegistryPath));
  const rolledBack = commit("Return to legacy");
  assert.equal(readPluginSourceRevision(fixture, rolledBack, family).descriptor, legacy);

  fs.rmSync(path.join(fixture, legacy));
  const sources = { ...pointers };

  for (const product of ["stark-ai-focus", "stark-ai-ads"]) {
    const directory = `plugin-sources/${product}/moved`;
    sources[product] = `${directory}/source.json`;
    write(sources[product], JSON.stringify({ name: product }));
    write(
      `${directory}/source.schema.json`,
      JSON.stringify({ type: "object", required: ["fixtureMarker"] }),
    );
  }

  write(pluginRegistryPath, JSON.stringify({ sources }));
  commit("Move optional descriptors and their owning schemas");
  assert.match(validateAdsPluginSource(fixture).errors.join("\n"), /fixtureMarker/u);
  await assert.rejects(
    buildFocusEntries({ root: fixture, endpoint: "https://focus-fixture.stark-ai.de/mcp" }),
    /fixtureMarker/u,
  );

  const cwd = process.cwd();

  const product = {
    family: "stark-ai-ads",
    inputs: () => [],
    entries: () => assert.fail("Dirty source reached packaging"),
  };

  try {
    process.chdir(fixture);
    write(sources[product.family], JSON.stringify({ name: product.family, version: "0.1.2" }));
    await assert.rejects(committedEntries(product), /must match commit/u);
    git("add", "--", sources[product.family]);
    await assert.rejects(committedEntries(product), /must match commit/u);
  } finally {
    process.chdir(cwd);
  }
} finally {
  fs.rmSync(fixture, { force: true, recursive: true });
}
