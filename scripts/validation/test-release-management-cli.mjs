import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createReleaseFixture, writeJson } from "./release-fixture-repo.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const preMajorBreakingFixture = createReleaseFixture();

try {
  writeJson(preMajorBreakingFixture.root, "package.json", {
    name: "fixture",
    version: "0.20.1",
    repository: "https://github.com/example/fixture.git",
  });
  const skillPath = path.join(preMajorBreakingFixture.root, "skills/test/demo/SKILL.md");
  const skillBefore = fs.readFileSync(skillPath, "utf-8");

  const preMajorBreakingImpact = spawnSync(
    process.execPath,
    [
      path.join(repositoryRoot, "scripts/release/manage-release.mjs"),
      "impact",
      "--kind",
      "breaking",
      "--skill",
      "demo",
    ],
    { cwd: preMajorBreakingFixture.root, encoding: "utf-8" },
  );

  assert.equal(
    preMajorBreakingImpact.status,
    0,
    preMajorBreakingImpact.stderr || preMajorBreakingImpact.stdout,
  );
  assert.equal(
    preMajorBreakingImpact.stdout,
    "demo: 0.1.0 -> 0.2.0 (breaking); no files changed.\n",
  );
  assert.equal(fs.readFileSync(skillPath, "utf-8"), skillBefore);
} finally {
  fs.rmSync(preMajorBreakingFixture.root, { recursive: true, force: true });
}

const missingConfirmation = spawnSync(
  process.execPath,
  [path.join(repositoryRoot, "scripts/release/manage-release.mjs"), "release-pr"],
  { cwd: repositoryRoot, encoding: "utf-8" },
);

assert.notEqual(missingConfirmation.status, 0);

assert.match(missingConfirmation.stderr, /rerun with --confirm/u);

const invalidRecoverySha = spawnSync(
  process.execPath,
  [
    path.join(repositoryRoot, "scripts/release/manage-release.mjs"),
    "publish-plan",
    "--recovery-release-sha",
    "abc123",
    "--confirm",
  ],
  { cwd: repositoryRoot, encoding: "utf-8" },
);

assert.notEqual(invalidRecoverySha.status, 0);

assert.match(invalidRecoverySha.stderr, /full lowercase 40-hex commit SHA/u);
