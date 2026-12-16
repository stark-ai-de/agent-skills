import { developerDescriptorPath } from "../../lib/plugin-source-reader.mjs";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {
  PLUGIN_SOURCE_PATH,
  PLUGIN_SOURCE_SCHEMA_PATH,
} from "../../lib/release-descriptor-paths.mjs";

export const copyFixtureFiles = (sourceRoot, destinationRoot, files) => {
  for (const relative of files) {
    const destination = path.join(destinationRoot, relative);

    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o755 });
    fs.copyFileSync(path.join(sourceRoot, relative), destination);
  }
};

export const copyReleaseDescriptorFixture = (repositoryRoot, fixture) => {
  copyFixtureFiles(repositoryRoot, fixture, [
    "plugin-sources/registry.json",
    PLUGIN_SOURCE_PATH,
    PLUGIN_SOURCE_SCHEMA_PATH,
  ]);

  return path.join(fixture, PLUGIN_SOURCE_PATH);
};

export const updateRemoteProfile = (root, description, { commonVersion } = {}) => {
  const descriptorPath = path.join(root, developerDescriptorPath(root));
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));

  if (commonVersion) {
    descriptor.version = commonVersion;
  }

  descriptor.openai.profiles["new-remote"].version = "1.0.1";
  descriptor.openai.profiles["new-remote"].description = description;
  descriptor.outputs.openaiArchive = "dist/openai/stark-ai-developer-tools-1.0.1.zip";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
};

export const releaseFailureCaseRunner =
  ({ createFixture, defaultValidate }) =>
  (name, expected, { options, prepare, validate = defaultValidate }) => {
    const fixture = createFixture(options);

    try {
      prepare(fixture.root);

      const result = validate(fixture.root, fixture.base);

      assert.notEqual(result.status, 0, `${name} must fail`);
      assert.match(result.stderr, expected);
    } finally {
      fs.rmSync(fixture.root, { recursive: true, force: true });
    }
  };
