import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { POST_RELEASE_CONTRACT_FILES } from "../release/post-release-contract.mjs";
import { git, outputValue, repositoryRoot, run } from "./post-release-case-process.mjs";

const contractFixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-contract-"));

try {
  const capturedRoot = path.join(contractFixtureRoot, "captured");
  const restoredRoot = path.join(contractFixtureRoot, "restored");
  run(process.execPath, [
    path.join(repositoryRoot, "scripts/release/post-release-contract.mjs"),
    "capture",
    "--destination",
    capturedRoot,
  ]);
  run(process.execPath, [
    path.join(capturedRoot, "scripts/release/post-release-contract.mjs"),
    "restore",
    "--destination",
    restoredRoot,
  ]);

  for (const relativePath of POST_RELEASE_CONTRACT_FILES) {
    assert.equal(fs.existsSync(path.join(capturedRoot, relativePath)), true, relativePath);
    assert.equal(fs.existsSync(path.join(restoredRoot, relativePath)), true, relativePath);
  }

  for (const [script, expected] of [
    ["prepare-release-subjects.mjs", /--github-output is required/u],
    ["render-post-release-receipt.mjs", /Usage:/u],
  ]) {
    const result = spawnSync("node", [path.join(capturedRoot, "scripts/release", script)], {
      encoding: "utf-8",
      cwd: capturedRoot,
    });

    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expected);
  }
} finally {
  fs.rmSync(contractFixtureRoot, { recursive: true, force: true });
}

const tagFixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "post-release-tag-"));

try {
  const remoteRoot = path.join(tagFixtureRoot, "remote.git");
  const workRoot = path.join(tagFixtureRoot, "work");
  fs.mkdirSync(workRoot, { recursive: true });
  git(["init", "--bare", remoteRoot], tagFixtureRoot);
  git(["init", "--initial-branch=main"], workRoot);
  git(["config", "user.email", "test@example.invalid"], workRoot);
  git(["config", "user.name", "Release Test"], workRoot);
  fs.writeFileSync(path.join(workRoot, "README.md"), "release fixture\n");
  git(["add", "README.md"], workRoot);
  git(["commit", "-m", "fixture"], workRoot);
  git(["tag", "-a", "v0.21.0", "-m", "v0.21.0"], workRoot);
  git(["tag", "v0.21.1"], workRoot);
  git(["remote", "add", "origin", remoteRoot], workRoot);
  git(
    ["push", "origin", "HEAD:refs/heads/main", "refs/tags/v0.21.0", "refs/tags/v0.21.1"],
    workRoot,
  );

  const outputPath = path.join(tagFixtureRoot, "tag-output");
  run(
    process.execPath,
    [
      path.join(repositoryRoot, "scripts/release/resolve-release-tag.mjs"),
      "--tag",
      "v0.21.0",
      "--github-output",
      outputPath,
    ],
    { cwd: workRoot },
  );
  assert.equal(outputValue(outputPath, "release_sha"), git(["rev-parse", "HEAD"], workRoot));
  assert.equal(outputValue(outputPath, "tag_annotated"), "true");
  assert.throws(() =>
    run(
      process.execPath,
      [
        path.join(repositoryRoot, "scripts/release/resolve-release-tag.mjs"),
        "--tag",
        "v0.21.1",
        "--github-output",
        outputPath,
      ],
      { cwd: workRoot },
    ),
  );
  assert.throws(() =>
    run(
      process.execPath,
      [
        path.join(repositoryRoot, "scripts/release/resolve-release-tag.mjs"),
        "--tag",
        "main",
        "--github-output",
        outputPath,
      ],
      { cwd: workRoot },
    ),
  );
  fs.writeFileSync(path.join(workRoot, "dirty.txt"), "dirty\n");
  assert.throws(() =>
    run(
      process.execPath,
      [
        path.join(repositoryRoot, "scripts/release/resolve-release-tag.mjs"),
        "--tag",
        "v0.21.0",
        "--github-output",
        outputPath,
      ],
      { cwd: workRoot },
    ),
  );
} finally {
  fs.rmSync(tagFixtureRoot, { recursive: true, force: true });
}
