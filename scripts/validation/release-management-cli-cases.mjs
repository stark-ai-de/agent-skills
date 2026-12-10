import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

import { mergeResponses, runMergeCli } from "./release-merge-cli-fixture.mjs";

const commitArgs = ["--commit", "a".repeat(40)];

const assertAuthorized = (args, transitionBase) => {
  const result = runMergeCli(mergeResponses(), args);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    authorized: true,
    pullRequest: 123,
    transitionBase,
  });
  assert.equal(
    result.githubOutput,
    `authorized=true\npull_request=123\ntransition_base=${transitionBase ?? ""}\n`,
  );
};

const assertUnmatched = () => {
  const result = runMergeCli({ ...mergeResponses(), associated: [] }, [
    ...commitArgs,
    "--allow-unmatched",
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    authorized: false,
    pullRequest: null,
    transitionBase: null,
  });
  assert.equal(result.githubOutput, "authorized=false\npull_request=\ntransition_base=\n");
  assert.deepEqual(result.calls, [`repos/example/repository/commits/${"a".repeat(40)}/pulls`]);
};

const rejectionCases = [
  {
    update: (data) => {
      data.associated = [];
    },
    message: "requires exactly one generated release",
    args: commitArgs,
  },
  {
    update: (data) => {
      data.associated.push({ ...data.pull, number: 124 });
    },
    message: "claimed by multiple",
    args: [...commitArgs, "--allow-unmatched"],
  },
  {
    update: (data) => {
      data.pull.user.avatar_url = "https://avatars.githubusercontent.com/in/43?v=4";
    },
    message: "App identity does not match",
    args: commitArgs,
  },
  {
    update: (data) => {
      data.commits = [[]];
    },
    message: "exactly one Release Please commit",
    args: ["--pull-request", "123"],
  },
  {
    update: (data) => {
      data.merge.parents = [];
    },
    message: "exact first-parent transition base",
    args: commitArgs,
  },
  {
    update: (data) => {
      data.pull.title = "ordinary changes";
    },
    message: "generated release pull request targeting main",
    args: ["--pull-request", "123", "--allow-unmatched"],
  },
];

const assertManagementArguments = () => {
  const repositoryRoot = path.resolve(import.meta.dirname, "../..");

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
};

export const runReleaseManagementCliCases = () => {
  assertManagementArguments();
  assertAuthorized(commitArgs, "b".repeat(40));
  assertAuthorized(["--pull-request", "123"], null);
  assertUnmatched();

  for (const { update, message, args } of rejectionCases) {
    const data = mergeResponses();
    update(data);
    const result = runMergeCli(data, args);
    assert.notEqual(result.status, 0, result.stdout);
    assert.ok(result.stderr.includes(message), result.stderr);
    assert.equal(result.githubOutput, "");
  }
};
