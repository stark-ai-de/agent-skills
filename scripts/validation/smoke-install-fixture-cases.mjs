import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { spawnSync } from "node:child_process";

export const runGit = function runGit(arguments_, cwd) {
  const result = spawnSync("git", arguments_, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  assert.equal(
    result.status,
    0,
    `git ${arguments_.join(" ")} failed: ${result.stderr || result.stdout}`,
  );
};

export const gitOutput = function gitOutput(arguments_, cwd) {
  const result = spawnSync("git", arguments_, {
    cwd,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  assert.equal(
    result.status,
    0,
    `git ${arguments_.join(" ")} failed: ${result.stderr || result.stdout}`,
  );

  return result.stdout;
};

export const writeFixtureFile = function writeFixtureFile(root, relativePath, contents) {
  const target = path.join(root, ...relativePath.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
};

export const assertNoCleanCopyArtifacts = function assertNoCleanCopyArtifacts(
  tmpRoot,
  destinationRoot,
) {
  assert.equal(fs.existsSync(destinationRoot), false);
  assert.deepEqual(
    fs
      .readdirSync(tmpRoot)
      .filter((name) => name.startsWith(`.${path.basename(destinationRoot)}-`)),
    [],
  );
};

export const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "smoke-install-contract-test-"));
