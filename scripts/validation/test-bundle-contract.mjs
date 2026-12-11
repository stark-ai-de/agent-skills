import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

import {
  EXPECTED_CODEX_SKILL_SOURCES,
  validateAllBundles,
  validateBundleFile,
} from "../lib/bundle-contract.mjs";
import { PLUGIN_SOURCE_PATH, PLUGIN_SOURCE_SCHEMA_PATH } from "../lib/release-descriptor-paths.mjs";

const copyPluginSource = function copyPluginSource(fixtureRoot) {
  fs.mkdirSync(path.dirname(path.join(fixtureRoot, PLUGIN_SOURCE_PATH)), {
    recursive: true,
    mode: 0o755,
  });
  fs.copyFileSync(
    path.join(repositoryRoot, PLUGIN_SOURCE_PATH),
    path.join(fixtureRoot, PLUGIN_SOURCE_PATH),
  );
  fs.copyFileSync(
    path.join(repositoryRoot, "plugin-sources/registry.json"),
    path.join(fixtureRoot, "plugin-sources/registry.json"),
  );
  fs.copyFileSync(
    path.join(repositoryRoot, PLUGIN_SOURCE_SCHEMA_PATH),
    path.join(fixtureRoot, PLUGIN_SOURCE_SCHEMA_PATH),
  );
};

const createFixture = function createFixture() {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skills-bundle-"));
  copyPluginSource(fixtureRoot);
  fs.cpSync(path.join(repositoryRoot, "skills"), path.join(fixtureRoot, "skills"), {
    recursive: true,
  });
  fs.copyFileSync(path.join(repositoryRoot, "README.md"), path.join(fixtureRoot, "README.md"));
  const guideRelative = "plugin-sources/stark-ai-developer/docs/guide.md";
  fs.mkdirSync(path.dirname(path.join(fixtureRoot, guideRelative)), { recursive: true });
  fs.copyFileSync(path.join(repositoryRoot, guideRelative), path.join(fixtureRoot, guideRelative));

  return fixtureRoot;
};

const readBundle = function readBundle(fixtureRoot) {
  return JSON.parse(fs.readFileSync(path.join(fixtureRoot, PLUGIN_SOURCE_PATH), "utf-8"));
};

const writeBundle = function writeBundle(fixtureRoot, bundle) {
  fs.writeFileSync(
    path.join(fixtureRoot, PLUGIN_SOURCE_PATH),
    `${JSON.stringify(bundle, null, 2)}\n`,
  );
};

const assertBundleFails = function assertBundleFails(fixtureRoot, expectedPattern) {
  const result = validateBundleFile(fixtureRoot, PLUGIN_SOURCE_PATH);
  assert.ok(
    result.errors.some((error) => expectedPattern.test(error)),
    result.errors.join("\n"),
  );
};

const repositoryRoot = path.resolve(import.meta.dirname, "../..");
const validatorPath = path.join(repositoryRoot, "scripts/plugin/validate-bundles.mjs");

const validFixture = createFixture();

try {
  const valid = spawnSync(process.execPath, [validatorPath, "--root", validFixture], {
    encoding: "utf-8",
  });

  assert.equal(valid.status, 0, valid.stderr || valid.stdout);

  const symlinkFixture = createFixture();
  const symlinkOutside = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skills-bundle-outside-"));

  try {
    const skillFile = path.join(
      symlinkFixture,
      "skills",
      "codex-operations",
      "codex-memory-curator",
      "SKILL.md",
    );

    const originalSkillFile = `${skillFile}.original`;
    fs.renameSync(skillFile, originalSkillFile);
    fs.writeFileSync(path.join(symlinkOutside, "SKILL.md"), "outside content\n");
    fs.symlinkSync(path.join(symlinkOutside, "SKILL.md"), skillFile);
    assertBundleFails(symlinkFixture, /SKILL\.md must be a regular file/u);
  } finally {
    fs.rmSync(symlinkOutside, { recursive: true, force: true });
    fs.rmSync(symlinkFixture, { recursive: true, force: true });
  }

  const nullFixture = createFixture();

  try {
    fs.writeFileSync(path.join(nullFixture, PLUGIN_SOURCE_PATH), "null\n");
    assertBundleFails(nullFixture, /must be object/u);
  } finally {
    fs.rmSync(nullFixture, { recursive: true, force: true });
  }

  const unsupportedFixture = createFixture();

  try {
    const bundle = readBundle(unsupportedFixture);
    bundle.unexpected = true;
    writeBundle(unsupportedFixture, bundle);
    assertBundleFails(unsupportedFixture, /must NOT have additional properties/u);
  } finally {
    fs.rmSync(unsupportedFixture, { recursive: true, force: true });
  }

  const pathFixture = createFixture();

  try {
    const bundle = readBundle(pathFixture);
    bundle.skills[0].source = "skills/codex-operations/../codex-memory-curator";
    writeBundle(pathFixture, bundle);
    assertBundleFails(pathFixture, /must match pattern|normalized POSIX path/u);
  } finally {
    fs.rmSync(pathFixture, { recursive: true, force: true });
  }

  const membershipFixture = createFixture();

  try {
    const bundle = readBundle(membershipFixture);
    bundle.skills.pop();
    writeBundle(membershipFixture, bundle);
    assertBundleFails(
      membershipFixture,
      new RegExp(`exactly ${EXPECTED_CODEX_SKILL_SOURCES.length} skills`, "u"),
    );
  } finally {
    fs.rmSync(membershipFixture, { recursive: true, force: true });
  }

  const identityFixture = createFixture();

  try {
    const bundle = readBundle(identityFixture);
    bundle.distributions.openaiPlugin = "a".repeat(60);
    writeBundle(identityFixture, bundle);
    assertBundleFails(identityFixture, /combined OpenAI identity exceeds 64/u);
  } finally {
    fs.rmSync(identityFixture, { recursive: true, force: true });
  }

  const readmeFixture = createFixture();

  try {
    const readmePath = path.join(readmeFixture, "README.md");
    const readme = fs.readFileSync(readmePath, "utf-8");
    fs.writeFileSync(
      readmePath,
      readme.replace(
        "Bundles use explicit, version-controlled manifests.",
        "Each bundle contains every public skill inferred from its category.",
      ),
    );
    const result = validateAllBundles(readmeFixture);
    assert.ok(result.errors.some((error) => /category\/all-public/u.test(error)));
  } finally {
    fs.rmSync(readmeFixture, { recursive: true, force: true });
  }
} finally {
  fs.rmSync(validFixture, { recursive: true, force: true });
}

console.log("Bundle contract fixtures passed.");
