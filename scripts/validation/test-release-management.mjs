import "./test-release-management-workflows.mjs";
import { mixedChangelog, releaseChangelog } from "./test-release-management-changelog.mjs";
import "./test-release-management-cli.mjs";
import "./test-release-impact-fixtures.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS,
  PRE_PUBLICATION_RECOVERY_MAX_COMMITS,
  PRE_PUBLICATION_RECOVERY_PATHS,
  prePublicationRecoveryErrors,
  releaseRecoveryComparisonErrors,
} from "../lib/release-management.mjs";
import {
  approvalRunErrors,
  isRecoveryApproval,
  mainCandidateContainmentErrors,
} from "../lib/release-approval.mjs";
import { releaseRecoverySubjectErrors } from "../lib/release-recovery-subjects.mjs";

import {
  missingReleasePleaseLifecycleLabels,
  RELEASE_PLEASE_LIFECYCLE_LABELS,
  successfulMainValidateRun,
  successfulPullRequestValidateRun,
} from "../lib/release-validation-runs.mjs";
import {
  evidenceRunCoversRelease,
  releaseStateChangedAt,
  selectPostReleaseEvidenceRun,
} from "../lib/post-release-evidence.mjs";
import { automatedReleaseVersionSupported } from "../lib/release-please-version.mjs";
import {
  GENERATED_RELEASE_FILES,
  generatedReleasePullRequestForCommit,
  isGeneratedReleaseMerge,
} from "../lib/release-please.mjs";
import { releasePleasePullRequestOwnershipErrors } from "../lib/release-please-ownership.mjs";
import { runCli as verifyReleaseRecoverySubjects } from "../release/verify-release-recovery-subjects.mjs";
import { recoverySubjectSetForVersion } from "../release/verify-prepublication-release-recovery.mjs";

import { createReleaseFixture, git, writeJson } from "./release-fixture-repo.mjs";
import { runImpact, runReleaseValidation } from "./release-fixture-process.mjs";

assert.equal(isRecoveryApproval({ authorized: true }, null, {}), false);

assert.throws(
  () => isRecoveryApproval({ authorized: true }, "a".repeat(40), {}),
  /ordinary generated release candidate/u,
);

assert.throws(
  () => isRecoveryApproval({ authorized: false }, null, {}),
  /neither an App-owned release candidate/u,
);

assert.throws(
  () => isRecoveryApproval({ authorized: false }, "a".repeat(40), { event: "push" }),
  /neither an App-owned release candidate/u,
);

assert.throws(
  () =>
    isRecoveryApproval({ authorized: false }, "a".repeat(40), {
      event: "workflow_dispatch",
      display_title: "wrong",
    }),
  /does not match the workflow run title/u,
);

assert.equal(
  isRecoveryApproval({ authorized: false }, "a".repeat(40), {
    event: "workflow_dispatch",
    display_title: `Publish Release · recovery ${"a".repeat(40)}`,
  }),
  true,
);

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const standaloneRecovery = fs.mkdtempSync(path.join(os.tmpdir(), "release-recovery-standalone-"));

try {
  const scriptsRoot = path.join(standaloneRecovery, "scripts");
  fs.mkdirSync(scriptsRoot);
  fs.cpSync(path.join(repositoryRoot, "scripts/lib"), path.join(scriptsRoot, "lib"), {
    recursive: true,
  });
  fs.cpSync(path.join(repositoryRoot, "scripts/release"), path.join(scriptsRoot, "release"), {
    recursive: true,
  });

  for (const script of [
    "verify-prepublication-release-recovery.mjs",
    "verify-release-completion.mjs",
  ]) {
    const result = spawnSync("node", [path.join(scriptsRoot, "release", script)], {
      cwd: standaloneRecovery,
      encoding: "utf-8",
    });

    assert.equal(result.status, 1, result.stderr);
    assert.ok(result.stderr.includes(`Usage: ${script}`), result.stderr);
  }
} finally {
  fs.rmSync(standaloneRecovery, { recursive: true, force: true });
}

const triggerClassifier = path.join(
  repositoryRoot,
  "scripts/release/classify-release-please-trigger.mjs",
);

const read = function read(relative) {
  return fs.readFileSync(path.join(repositoryRoot, relative), "utf-8");
};

const prepareGeneratedRelease = function prepareGeneratedRelease(
  root,
  version = "0.21.0",
  options = {},
) {
  const rootPackage = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
  rootPackage.version = version;

  if (options.packageExtra) {
    rootPackage.scripts = { unexpected: "true" };
  }

  writeJson(root, "package.json", rootPackage);
  const manifest = { ".": version };

  if (options.manifestExtra) {
    manifest.unexpected = version;
  }

  writeJson(root, ".release-please-manifest.json", manifest);
  fs.writeFileSync(path.join(root, "CHANGELOG.md"), releaseChangelog(version, options));
};

const config = JSON.parse(read("release-please-config.json"));
const bootstrapConfig = JSON.parse(read("release-please-config.v0.21.0.json"));
const manifest = JSON.parse(read(".release-please-manifest.json"));
const rootPackage = JSON.parse(read("package.json"));

assert.equal(config["release-type"], "node");

assert.equal(config["changelog-type"], "github");

assert.equal(config["skip-github-release"], true);

assert.equal(config["include-v-in-tag"], true);

assert.equal(config["include-component-in-tag"], false);

assert.equal(config["bump-minor-pre-major"], true);

assert.equal(config["bump-patch-for-minor-pre-major"], false);

assert.equal(config["draft-pull-request"], true);

assert.equal(config["pull-request-title-pattern"], `chore(release): release \${version}`);

assert.equal(config.label, "autorelease: pending");

assert.equal(config["release-label"], "autorelease: tagged");

assert.equal(config["release-as"], undefined, "the bootstrap override must not persist in config");

assert.deepEqual(Object.keys(config.packages), ["."]);

assert.equal(bootstrapConfig.packages["."]["release-as"], "0.21.0");

const normalizedBootstrapConfig = structuredClone(bootstrapConfig);

delete normalizedBootstrapConfig.packages["."]["release-as"];

assert.deepEqual(
  normalizedBootstrapConfig,
  config,
  "the one-time manifest config must differ only by its package-local release-as override",
);

assert.ok(
  manifest["."] === "0.20.1" || automatedReleaseVersionSupported(manifest["."]),
  "repository manifest must be the bootstrap baseline or a supported automated release",
);

assert.equal(rootPackage.version, manifest["."], "root package and manifest versions must match");

assert.equal(
  isGeneratedReleaseMerge({
    changedFiles: GENERATED_RELEASE_FILES.toReversed(),
    associatedTitles: ["chore(release): release 0.21.0"],
  }),
  true,
);

assert.equal(
  isGeneratedReleaseMerge({
    changedFiles: GENERATED_RELEASE_FILES,
    commitTitle: "chore(release): release 0.21.0 (#123)",
  }),
  true,
);

assert.equal(
  isGeneratedReleaseMerge({
    changedFiles: [...GENERATED_RELEASE_FILES, "README.md"],
    associatedTitles: ["chore(release): release 0.21.0"],
  }),
  false,
);

assert.equal(
  isGeneratedReleaseMerge({
    changedFiles: GENERATED_RELEASE_FILES,
    associatedTitles: ["feat: unrelated"],
  }),
  false,
);

const releaseFixture = createReleaseFixture();

try {
  writeJson(releaseFixture.root, "package.json", {
    name: "fixture",
    version: "0.21.0",
  });
  writeJson(releaseFixture.root, ".release-please-manifest.json", {
    ".": "0.21.0",
  });
  fs.writeFileSync(path.join(releaseFixture.root, "CHANGELOG.md"), releaseChangelog("0.21.0"));
  const result = runImpact(releaseFixture.root, releaseFixture.base);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.githubOutput.contract_kind, "release-pr");

  const githubReleaseChangelog = releaseChangelog("0.21.0").replace(
    "### Features\n\n* add release automation",
    "## What's Changed\n\n* add release automation\n\n## New Contributors\n\n* @contributor",
  );

  fs.writeFileSync(path.join(releaseFixture.root, "CHANGELOG.md"), githubReleaseChangelog);
  const githubResult = runImpact(releaseFixture.root, releaseFixture.base);
  assert.equal(githubResult.status, 0, githubResult.stderr || githubResult.stdout);
  assert.equal(githubResult.githubOutput.contract_kind, "release-pr");

  fs.writeFileSync(
    path.join(releaseFixture.root, "CHANGELOG.md"),
    githubReleaseChangelog.replace("- Baseline.", "- Rewritten history."),
  );
  const rewrittenHistoryResult = runImpact(releaseFixture.root, releaseFixture.base);
  assert.notEqual(rewrittenHistoryResult.status, 0);
  assert.match(rewrittenHistoryResult.stderr, /all existing bytes must remain unchanged/u);
  fs.writeFileSync(path.join(releaseFixture.root, "CHANGELOG.md"), githubReleaseChangelog);

  git(releaseFixture.root, ["add", ...GENERATED_RELEASE_FILES]);
  git(releaseFixture.root, ["commit", "--quiet", "-m", "chore(release): release 0.21.0"]);
  const output = path.join(releaseFixture.root, "github-output.txt");

  const classifier = spawnSync(process.execPath, [triggerClassifier, "--github-output"], {
    cwd: releaseFixture.root,
    encoding: "utf-8",
    env: {
      ...process.env,
      EVENT_NAME: "push",
      BEFORE_SHA: releaseFixture.base,
      ASSOCIATED_TITLES: "chore(release): release 0.21.0",
      COMMIT_TITLE: "chore(release): release 0.21.0",
      GITHUB_OUTPUT: output,
    },
  });

  assert.equal(classifier.status, 0, classifier.stderr || classifier.stdout);
  assert.equal(fs.readFileSync(output, "utf-8"), "skip=true\n");
} finally {
  fs.rmSync(releaseFixture.root, { recursive: true, force: true });
}

const independentSkillReleaseFixture = createReleaseFixture({
  skillVersion: "1.0.0",
  validateSkillsStub: true,
});

try {
  prepareGeneratedRelease(independentSkillReleaseFixture.root, "0.21.0");

  const result = runReleaseValidation(
    independentSkillReleaseFixture.root,
    independentSkillReleaseFixture.base,
    "0.21.0",
  );

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /Release v0\.21\.0 validated\./u);
} finally {
  fs.rmSync(independentSkillReleaseFixture.root, { recursive: true, force: true });
}

for (const [name, options, expected] of [
  ["missing public skill version", { skillVersion: null }, /must set metadata\.version/u],
  ["malformed public skill version", { skillVersion: "not-semver" }, /must use x\.y\.z semver/u],
  [
    "internal skill marked public",
    { skillVersion: "0.1.0", skillInternal: true },
    /public skills must not set metadata\.internal: true/u,
  ],
]) {
  const fixture = createReleaseFixture({ ...options, validateSkillsStub: true });

  try {
    prepareGeneratedRelease(fixture.root, "0.21.0");
    const result = runReleaseValidation(fixture.root, fixture.base, "0.21.0");
    assert.notEqual(result.status, 0, `${name} must fail`);
    assert.match(result.stderr, expected);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
}

const overbroadReleaseFixture = createReleaseFixture();

try {
  writeJson(overbroadReleaseFixture.root, "package.json", {
    name: "fixture",
    version: "0.21.0",
  });
  writeJson(overbroadReleaseFixture.root, ".release-please-manifest.json", {
    ".": "0.21.0",
  });
  fs.writeFileSync(path.join(overbroadReleaseFixture.root, "CHANGELOG.md"), mixedChangelog);
  fs.writeFileSync(path.join(overbroadReleaseFixture.root, "README.md"), "overbroad\n");
  const result = runImpact(overbroadReleaseFixture.root, overbroadReleaseFixture.base);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /may change only/u);
} finally {
  fs.rmSync(overbroadReleaseFixture.root, { recursive: true, force: true });
}

for (const [name, prepare, expected] of [
  [
    "unsupported bootstrap patch",
    (root) => prepareGeneratedRelease(root, "0.20.2"),
    /first generated release.*0\.21\.0/iu,
  ],
  [
    "generated package extra key",
    (root) => prepareGeneratedRelease(root, "0.21.0", { packageExtra: true }),
    /only package\.json version/u,
  ],
  [
    "generated manifest extra key",
    (root) => prepareGeneratedRelease(root, "0.21.0", { manifestExtra: true }),
    /only the root manifest version/u,
  ],
  [
    "generated changelog preamble rewrite",
    (root) =>
      prepareGeneratedRelease(root, "0.21.0", {
        preamble: "# Changed Changelog",
      }),
    /all existing bytes must remain unchanged/u,
  ],
  [
    "generated changelog release not newest",
    (root) => prepareGeneratedRelease(root, "0.21.0", { afterBaseline: true }),
    /newest CHANGELOG\.md release heading/u,
  ],
  ...["0.22.0-rc.1", "[0.22.x](https://github.com/example/repo/releases)"].map((heading) => [
    `generated changelog unsupported version heading ${heading}`,
    (root) => {
      prepareGeneratedRelease(root, "0.21.0");
      const changelogPath = path.join(root, "CHANGELOG.md");
      fs.writeFileSync(
        changelogPath,
        fs.readFileSync(changelogPath, "utf-8").replace("### Features", `## ${heading}`),
      );
    },
    /all existing bytes must remain unchanged/u,
  ]),
]) {
  const fixture = createReleaseFixture();

  try {
    prepare(fixture.root);
    const result = runImpact(fixture.root, fixture.base);
    assert.notEqual(result.status, 0, `${name} must fail`);
    assert.match(result.stderr, expected);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
}

for (const [name, mutate, expected] of [
  [
    "feature manifest edit",
    (root) =>
      writeJson(root, ".release-please-manifest.json", {
        ".": "0.20.1",
        extra: true,
      }),
    /Feature PRs must not change \.release-please-manifest\.json/u,
  ],
  [
    "feature root changelog edit",
    (root) => fs.appendFileSync(path.join(root, "CHANGELOG.md"), "feature note\n"),
    /Feature PRs must not change the root CHANGELOG\.md/u,
  ],
]) {
  const fixture = createReleaseFixture();

  try {
    mutate(fixture.root);
    const result = runImpact(fixture.root, fixture.base);
    assert.notEqual(result.status, 0, `${name} must fail`);
    assert.match(result.stderr, expected);
  } finally {
    fs.rmSync(fixture.root, { recursive: true, force: true });
  }
}

const bootstrapFixture = createReleaseFixture({ manifest: false });

try {
  writeJson(bootstrapFixture.root, ".release-please-manifest.json", {
    ".": "0.20.1",
  });
  const result = runImpact(bootstrapFixture.root, bootstrapFixture.base);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.githubOutput.contract_kind, "none");
} finally {
  fs.rmSync(bootstrapFixture.root, { recursive: true, force: true });
}

const invalidBootstrapFixture = createReleaseFixture({ manifest: false });

try {
  writeJson(invalidBootstrapFixture.root, ".release-please-manifest.json", {
    ".": "0.20.1",
    unexpected: "0.20.1",
  });
  const result = runImpact(invalidBootstrapFixture.root, invalidBootstrapFixture.base);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /must contain only the existing package\.json baseline/u);
} finally {
  fs.rmSync(invalidBootstrapFixture.root, { recursive: true, force: true });
}

const appId = 12_345;
const appSlug = "release-please-test";
const botLogin = `${appSlug}[bot]`;
const releaseCommitSha = "a".repeat(40);
const mergeCommitSha = "b".repeat(40);

const releasePullRequest = {
  number: 42,
  title: "chore(release): release 0.21.0",
  merged_at: "2026-08-26T12:00:00Z",
  merge_commit_sha: mergeCommitSha,
  base: { ref: "main" },
  head: {
    ref: "release-please--branches--main--components--agent-skills",
    sha: releaseCommitSha,
    repo: { full_name: "stark-ai-de/agent-skills" },
  },
  user: {
    id: 67_890,
    login: botLogin,
    type: "Bot",
    avatar_url: `https://avatars.githubusercontent.com/in/${appId}?v=4`,
    html_url: `https://github.com/apps/${appSlug}`,
  },
};

const releasePleaseCommit = {
  sha: releaseCommitSha,
  author: { login: botLogin },
  committer: { login: "web-flow" },
  parents: [{ sha: "c".repeat(40) }],
  commit: {
    message: releasePullRequest.title,
    author: {
      name: botLogin,
      email: `${releasePullRequest.user.id}+${botLogin}@users.noreply.github.com`,
    },
    committer: { name: "GitHub", email: "noreply@github.com" },
    verification: { verified: true, reason: "valid" },
  },
};

const provenance = (overrides = {}) =>
  releasePleasePullRequestOwnershipErrors({
    pullRequest: releasePullRequest,
    commits: [releasePleaseCommit],
    repository: "stark-ai-de/agent-skills",
    expectedAppId: appId,
    ...overrides,
  });

const provenanceForUser = (user) =>
  provenance({
    pullRequest: {
      ...releasePullRequest,
      user: { ...releasePullRequest.user, ...user },
    },
  });

assert.deepEqual(provenance(), []);

assert.equal(
  generatedReleasePullRequestForCommit([releasePullRequest], mergeCommitSha)?.number,
  releasePullRequest.number,
);

assert.equal(generatedReleasePullRequestForCommit([releasePullRequest], "d".repeat(40)), null);

assert.match(provenance({ expectedAppId: 999 }).join(";"), /App identity/u);

assert.match(provenance({ expectedAppId: "not-an-app-id" }).join(";"), /App identity/u);

assert.match(
  provenanceForUser({
    avatar_url: "https://avatars.githubusercontent.com/in/not-an-app-id?v=4",
  }).join(";"),
  /App identity/u,
);

assert.match(
  provenanceForUser({ avatar_url: `https://example.com/in/${appId}?v=4` }).join(";"),
  /App identity/u,
);

assert.match(provenanceForUser({ avatar_url: undefined }).join(";"), /App identity/u);

assert.match(provenanceForUser({ type: "User" }).join(";"), /configured App bot/u);

assert.match(provenanceForUser({ id: undefined }).join(";"), /configured App bot/u);

assert.match(
  provenanceForUser({ id: String(releasePullRequest.user.id) }).join(";"),
  /configured App bot/u,
);

assert.match(provenanceForUser({ login: "other-app[bot]" }).join(";"), /configured App bot/u);

assert.match(
  provenanceForUser({ html_url: "https://github.com/apps/other-app" }).join(";"),
  /configured App bot/u,
);

assert.match(provenanceForUser({ html_url: undefined }).join(";"), /configured App bot/u);

const renamedAppSlug = "renamed-release-please-test";
const renamedBotLogin = `${renamedAppSlug}[bot]`;

const renamedPullRequest = {
  ...releasePullRequest,
  user: {
    ...releasePullRequest.user,
    login: renamedBotLogin,
    html_url: `https://github.com/apps/${renamedAppSlug}`,
  },
};

const renamedReleasePleaseCommit = {
  ...releasePleaseCommit,
  author: { login: renamedBotLogin },
  commit: {
    ...releasePleaseCommit.commit,
    author: {
      name: renamedBotLogin,
      email: `${renamedPullRequest.user.id}+${renamedBotLogin}@users.noreply.github.com`,
    },
  },
};

assert.deepEqual(
  provenance({
    pullRequest: renamedPullRequest,
    commits: [renamedReleasePleaseCommit],
  }),
  [],
  "a self-consistent App slug rename remains bound to the same immutable App ID",
);

assert.match(
  provenance({
    pullRequest: {
      ...releasePullRequest,
      head: {
        ...releasePullRequest.head,
        repo: { full_name: "other/repository" },
      },
    },
  }).join(";"),
  /repository-local/u,
);

assert.match(
  provenance({
    commits: [{ ...releasePleaseCommit, author: { login: "human" } }],
  }).join(";"),
  /not authored/u,
);

assert.match(
  provenance({ commits: [releasePleaseCommit, releasePleaseCommit] }).join(";"),
  /exactly one/u,
);

assert.match(
  provenance({
    commits: [
      {
        ...releasePleaseCommit,
        commit: {
          ...releasePleaseCommit.commit,
          verification: { verified: false, reason: "unsigned" },
        },
      },
    ],
  }).join(";"),
  /signature/u,
);

const waitingPublishRun = {
  path: ".github/workflows/publish-release.yml",
  event: "push",
  head_branch: "main",
  head_sha: mergeCommitSha,
  status: "waiting",
  conclusion: null,
};

assert.deepEqual(RELEASE_PLEASE_LIFECYCLE_LABELS, ["autorelease: pending", "autorelease: tagged"]);

assert.deepEqual(
  missingReleasePleaseLifecycleLabels([{ name: "autorelease: tagged" }, { name: "unrelated" }]),
  ["autorelease: pending"],
);

assert.deepEqual(
  missingReleasePleaseLifecycleLabels(RELEASE_PLEASE_LIFECYCLE_LABELS.map((name) => ({ name }))),
  [],
);

const containedCandidate = {
  branch: { protected: true, commit: { sha: mergeCommitSha } },
  comparison: {
    status: "identical",
    ahead_by: 0,
    behind_by: 0,
    total_commits: 0,
    base_commit: { sha: mergeCommitSha },
    merge_base_commit: { sha: mergeCommitSha },
    commits: [],
  },
};

const advancedMainSha = "d".repeat(40);

const containedAfterMainAdvance = {
  branch: { protected: true, commit: { sha: advancedMainSha } },
  comparison: {
    status: "ahead",
    ahead_by: 1,
    behind_by: 0,
    total_commits: 1,
    base_commit: { sha: mergeCommitSha },
    merge_base_commit: { sha: mergeCommitSha },
    commits: [{ sha: advancedMainSha }],
  },
};

assert.deepEqual(approvalRunErrors(waitingPublishRun, containedCandidate), []);

assert.deepEqual(
  approvalRunErrors(waitingPublishRun, containedAfterMainAdvance),
  [],
  "a previously validated release candidate may remain waiting while protected main advances",
);

assert.deepEqual(
  mainCandidateContainmentErrors({
    candidateSha: mergeCommitSha,
    ...containedAfterMainAdvance,
  }),
  [],
);

assert.match(
  mainCandidateContainmentErrors({
    candidateSha: mergeCommitSha,
    ...containedAfterMainAdvance,
    comparison: {
      ...containedAfterMainAdvance.comparison,
      commits: [{ sha: "e".repeat(40) }],
    },
  }).join(";"),
  /comparison head is not the observed main revision/u,
);

assert.match(
  mainCandidateContainmentErrors({
    candidateSha: mergeCommitSha,
    ...containedCandidate,
    comparison: {
      ...containedCandidate.comparison,
      merge_base_commit: { sha: "e".repeat(40) },
    },
  }).join(";"),
  /merge base is not the release candidate/u,
);

assert.match(
  mainCandidateContainmentErrors({
    candidateSha: mergeCommitSha,
    ...containedCandidate,
    comparison: { ...containedCandidate.comparison, ahead_by: 1 },
  }).join(";"),
  /comparison distance is inconsistent with identical revisions/u,
);

assert.match(
  mainCandidateContainmentErrors({
    candidateSha: mergeCommitSha,
    ...containedAfterMainAdvance,
    comparison: { ...containedAfterMainAdvance.comparison, behind_by: 1 },
  }).join(";"),
  /comparison distance is inconsistent with an advanced main revision/u,
);

for (const comparison of [
  { ...containedAfterMainAdvance.comparison, ahead_by: 2 },
  { ...containedAfterMainAdvance.comparison, total_commits: 2 },
]) {
  assert.match(
    mainCandidateContainmentErrors({
      candidateSha: mergeCommitSha,
      ...containedAfterMainAdvance,
      comparison,
    }).join(";"),
    /comparison distance is inconsistent with an advanced main revision/u,
  );
}

assert.match(
  approvalRunErrors(
    { ...waitingPublishRun, path: ".github/workflows/foreign.yml" },
    containedCandidate,
  ).join(";"),
  /not Publish Release/u,
);

assert.match(
  approvalRunErrors(waitingPublishRun, {
    ...containedAfterMainAdvance,
    comparison: { ...containedAfterMainAdvance.comparison, status: "diverged" },
  }).join(";"),
  /not contained/u,
);

assert.match(
  approvalRunErrors(waitingPublishRun, {
    ...containedAfterMainAdvance,
    branch: { ...containedAfterMainAdvance.branch, protected: false },
  }).join(";"),
  /not protected/u,
);

assert.match(
  approvalRunErrors(
    { ...waitingPublishRun, status: "completed", conclusion: "success" },
    containedCandidate,
  ).join(";"),
  /not waiting/u,
);

const recoveryOriginSha = mergeCommitSha;
const recoveryCandidateSha = advancedMainSha;
const recoveryControllerSha = "e".repeat(40);

const recoveryValidationRun = {
  databaseId: 123_456,
  event: "push",
  headBranch: "main",
  headSha: recoveryOriginSha,
  status: "completed",
  conclusion: "success",
};

const recoveryReleasePullRequest = {
  number: 70,
  merged_at: "2026-09-03T10:00:00Z",
  merge_commit_sha: recoveryOriginSha,
  base: { ref: "main" },
  head: {
    ref: "release-please--branches--main--components--agent-skills",
    sha: "9".repeat(40),
  },
};

const recoveryPullRequestValidationRun = {
  databaseId: 123_455,
  event: "pull_request",
  headBranch: recoveryReleasePullRequest.head.ref,
  headSha: recoveryReleasePullRequest.head.sha,
  status: "completed",
  conclusion: "success",
};

const recoveryComparison = {
  status: "ahead",
  ahead_by: 2,
  behind_by: 0,
  total_commits: 2,
  base_commit: { sha: recoveryOriginSha },
  merge_base_commit: { sha: recoveryOriginSha },
  commits: [{ sha: recoveryControllerSha }, { sha: recoveryCandidateSha }],
  files: PRE_PUBLICATION_RECOVERY_PATHS.map((filename) => ({
    filename,
    status:
      filename.startsWith(
        "docs/adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.",
      ) ||
      filename.startsWith(
        "docs/adrs/0062-admit-release-reconciler-repairs-to-unpublished-recovery.",
      ) ||
      filename.startsWith("scripts/release/verify-")
        ? "added"
        : "modified",
  })),
};

const recoveryImmutableFiles = PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS.map(
  (immutablePath, index) => ({
    path: immutablePath,
    originBlobSha: String(index + 1).repeat(40),
    candidateBlobSha: String(index + 1).repeat(40),
  }),
);

const recoveryInput = (overrides = {}) => ({
  releaseOriginSha: recoveryOriginSha,
  candidateSha: recoveryCandidateSha,
  branch: { protected: true, commit: { sha: recoveryCandidateSha } },
  comparison: recoveryComparison,
  validateRuns: [recoveryValidationRun],
  releasePullRequest: recoveryReleasePullRequest,
  releasePullRequestFiles: GENERATED_RELEASE_FILES.map((filename) => ({
    filename,
    status: "modified",
  })),
  releasePullRequestValidateRuns: [recoveryPullRequestValidationRun],
  immutableFiles: recoveryImmutableFiles,
  releaseExists: false,
  tagExists: false,
  ...overrides,
});

assert.equal(PRE_PUBLICATION_RECOVERY_MAX_COMMITS, 4);

assert.equal(new Set(PRE_PUBLICATION_RECOVERY_PATHS).size, PRE_PUBLICATION_RECOVERY_PATHS.length);

assert.deepEqual(
  PRE_PUBLICATION_RECOVERY_PATHS.filter((filename) => filename.startsWith("docs/adrs/0078-")),
  [],
  "ADR-0078 must not expand the fixed recovery allowlist",
);

assert.deepEqual(
  successfulMainValidateRun([recoveryValidationRun], recoveryOriginSha),
  recoveryValidationRun,
);

assert.deepEqual(
  successfulPullRequestValidateRun(
    [recoveryPullRequestValidationRun],
    recoveryReleasePullRequest.head.sha,
    recoveryReleasePullRequest.head.ref,
  ),
  recoveryPullRequestValidationRun,
);

assert.equal(
  successfulMainValidateRun(
    [{ ...recoveryValidationRun, conclusion: "failure" }],
    recoveryOriginSha,
  ),
  null,
);

assert.deepEqual(prePublicationRecoveryErrors(recoveryInput()), []);

assert.deepEqual(
  releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryCandidateSha,
    comparison: {
      ...recoveryComparison,
      files: [{ filename: "scripts/release/reconcile-github-release.mjs", status: "modified" }],
    },
  }),
  [],
  "a reconciler repair alone must satisfy the guarded controller-change check",
);

assert.deepEqual(
  releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryCandidateSha,
    comparison: {
      ...recoveryComparison,
      files: [{ filename: ".github/workflows/publish-release.yml", status: "modified" }],
    },
  }),
  [],
  "the publication workflow remains a qualifying controller change",
);

assert.deepEqual(
  recoveryComparison.files.map((file) => file.filename).toSorted(),
  [...PRE_PUBLICATION_RECOVERY_PATHS].toSorted(),
  "the accepted recovery fixture must exercise every fixed allowlist path",
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      branch: { protected: true, commit: { sha: "f".repeat(40) } },
    }),
  ).join(";"),
  /not the exact protected main revision/u,
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        commits: [recoveryControllerSha],
      },
    }),
  ).join(";"),
  /commit response is incomplete/u,
);

assert.match(
  releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryOriginSha,
    comparison: {
      ...recoveryComparison,
      status: "identical",
      ahead_by: 0,
      total_commits: 0,
      commits: [],
    },
  }).join(";"),
  /must be newer|not a strict descendant/u,
  "an equal origin and candidate must not enter recovery",
);

assert.match(
  releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryCandidateSha,
    comparison: {
      ...recoveryComparison,
      status: "diverged",
      behind_by: 1,
    },
  }).join(";"),
  /not a strict descendant/u,
  "a diverged candidate must not enter recovery",
);

for (const [boundary, comparison] of [
  ["comparison base", { ...recoveryComparison, base_commit: { sha: recoveryControllerSha } }],
  ["merge base", { ...recoveryComparison, merge_base_commit: { sha: recoveryControllerSha } }],
]) {
  assert.match(
    releaseRecoveryComparisonErrors({
      releaseOriginSha: recoveryOriginSha,
      candidateSha: recoveryCandidateSha,
      comparison,
    }).join(";"),
    new RegExp(`recovery ${boundary} is not the release origin`, "u"),
  );
}

assert.match(
  releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryCandidateSha,
    comparison: {
      ...recoveryComparison,
      ahead_by: PRE_PUBLICATION_RECOVERY_MAX_COMMITS + 1,
      total_commits: PRE_PUBLICATION_RECOVERY_MAX_COMMITS + 1,
      commits: [
        ...Array.from({ length: PRE_PUBLICATION_RECOVERY_MAX_COMMITS }, (_, index) => ({
          sha: String(index + 1).repeat(40),
        })),
        { sha: recoveryCandidateSha },
      ],
    },
  }).join(";"),
  /exceeds the reviewed bound/u,
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [
          {
            filename: "skills/engineering-workflows/example/SKILL.md",
            status: "modified",
          },
        ],
      },
    }),
  ).join(";"),
  /path is not allowed/u,
);

for (const filename of [
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.short.md",
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.long.md",
  "docs/adrs/0078-recover-unpublished-releases-with-tag-specific-subjects.guide.md",
]) {
  const errors = releaseRecoveryComparisonErrors({
    releaseOriginSha: recoveryOriginSha,
    candidateSha: recoveryCandidateSha,
    comparison: {
      ...recoveryComparison,
      files: [
        { filename: ".github/workflows/publish-release.yml", status: "modified" },
        { filename, status: "added" },
      ],
    },
  });

  assert.ok(
    errors.includes(`recovery path is not allowed: ${filename}`),
    `recovery must reject additional ADR path ${filename}`,
  );
}

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [
          {
            filename: "scripts/lib/release-management.mjs",
            previous_filename: "scripts/lib/old-release-management.mjs",
            status: "renamed",
          },
        ],
      },
    }),
  ).join(";"),
  /file status is not allowed/u,
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [
          { filename: ".github/workflows/publish-release.yml", status: "modified" },
          { filename: "docs/publishing.md", status: "removed" },
        ],
      },
    }),
  ).join(";"),
  /file status is not allowed/u,
  "removed recovery paths must fail even when the publication workflow changed",
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [
          {
            filename:
              "docs/adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.long.md",
            status: "added",
          },
        ],
      },
    }),
  ).join(";"),
  /does not change the guarded publication controller/u,
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [{ filename: "scripts/validation/test-release-reconciler.mjs", status: "modified" }],
      },
    }),
  ).join(";"),
  /does not change the guarded publication controller/u,
  "a regression test alone cannot authorize replacement publication",
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      comparison: {
        ...recoveryComparison,
        files: [{ filename: "scripts/release/other-controller.mjs", status: "modified" }],
      },
    }),
  ).join(";"),
  /path is not allowed/u,
  "other release scripts remain outside the fixed allowlist",
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      immutableFiles: recoveryImmutableFiles.map((file) =>
        file.path === "package.json" ? { ...file, candidateBlobSha: "f".repeat(40) } : file,
      ),
    }),
  ).join(";"),
  /immutable release input changed.*package\.json/u,
);

assert.match(
  prePublicationRecoveryErrors(recoveryInput({ validateRuns: [] })).join(";"),
  /no successful hosted Validate/u,
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      releasePullRequestFiles: [
        ...GENERATED_RELEASE_FILES.map((filename) => ({
          filename,
          status: "modified",
        })),
        { filename: "README.md", status: "modified" },
      ],
    }),
  ).join(";"),
  /did not change exactly the generated release files/u,
);

assert.match(
  prePublicationRecoveryErrors(recoveryInput({ releasePullRequestValidateRuns: [] })).join(";"),
  /pull request has no successful hosted Validate run/u,
);

assert.match(
  prePublicationRecoveryErrors(recoveryInput({ releaseExists: true })).join(";"),
  /GitHub Release is not proven absent/u,
);

assert.match(
  prePublicationRecoveryErrors(recoveryInput({ tagExists: true })).join(";"),
  /target tag is not proven absent/u,
);

assert.match(
  prePublicationRecoveryErrors(recoveryInput({ releaseExists: true, tagExists: true })).join(";"),
  /target-version GitHub Release is not proven absent;target tag is not proven absent/u,
  "a historical tag/release cannot be reused as an unpublished recovery target",
);

assert.match(
  prePublicationRecoveryErrors(
    recoveryInput({
      branch: { protected: false, commit: { sha: recoveryCandidateSha } },
    }),
  ).join(";"),
  /main is not protected/u,
  "recovery must not target an unprotected main revision",
);

const mainAfterRecoverySha = "f".repeat(40);

assert.deepEqual(
  prePublicationRecoveryErrors(
    recoveryInput({
      branch: { protected: true, commit: { sha: mainAfterRecoverySha } },
      allowContainedCandidate: true,
      candidateContainmentComparison: {
        status: "ahead",
        ahead_by: 1,
        behind_by: 0,
        total_commits: 1,
        base_commit: { sha: recoveryCandidateSha },
        merge_base_commit: { sha: recoveryCandidateSha },
        commits: [{ sha: mainAfterRecoverySha }],
      },
    }),
  ),
  [],
  "approval may re-prove an already authorized replacement candidate contained in newer main",
);

const releaseSubjects = {
  schemaVersion: 1,
  status: "pass",
  sourceRevision: {
    commit: recoveryOriginSha,
    tag: "manual-review-required",
    state: "clean",
  },
  releaseVersion: "0.21.0",
  pluginVersion: "1.1.0",
  archiveProfile: "zip-store-v1",
  subjects: {
    openai: { name: "openai.zip", sha256: "1".repeat(64), bytes: 10 },
    portable: { name: "portable.zip", sha256: "2".repeat(64), bytes: 20 },
  },
  differences: [],
};

const replacementSubjects = {
  ...structuredClone(releaseSubjects),
  sourceRevision: {
    ...releaseSubjects.sourceRevision,
    commit: recoveryCandidateSha,
  },
};

assert.deepEqual(releaseRecoverySubjectErrors(releaseSubjects, replacementSubjects), []);

assert.equal(recoverySubjectSetForVersion("0.31.9"), "legacy");

assert.equal(recoverySubjectSetForVersion("0.32.0"), "multi-profile");

assert.throws(() => recoverySubjectSetForVersion("0.32"), /invalid/u);

assert.match(
  releaseRecoverySubjectErrors(releaseSubjects, {
    ...structuredClone(replacementSubjects),
    subjects: {
      ...replacementSubjects.subjects,
      openai: {
        ...replacementSubjects.subjects.openai,
        sha256: "3".repeat(64),
      },
    },
  }).join(";"),
  /not payload-equivalent/u,
);

assert.match(
  releaseRecoverySubjectErrors(releaseSubjects, {
    ...structuredClone(replacementSubjects),
    sourceRevision: { ...replacementSubjects.sourceRevision, tag: "v0.21.0" },
  }).join(";"),
  /untagged validation marker/u,
);

const multiProfileSubjects = {
  schemaVersion: 2,
  status: "pass",
  sourceRevision: { ...releaseSubjects.sourceRevision },
  releaseVersion: "0.32.0",
  pluginVersion: "1.19.6",
  archiveProfile: "zip-store-v1",
  openaiProfile: {
    profile: "new-remote",
    pluginId: "stark-ai-developer-tools",
    version: "1.0.0",
    displayName: "Tools",
    transport: "http",
    archive: "dist/openai/stark-ai-developer-tools-1.0.0.zip",
    url: "https://skills-mcp.stark-ai.de/mcp",
    listingUrl: "https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8",
  },
  openaiSkillsOnlyProfile: {
    profile: "existing-skills-only",
    pluginId: "stark-ai-developer",
    version: "1.19.6",
    displayName: "Developer",
    transport: "none",
    archive: "dist/openai/stark-ai-developer-1.19.6.zip",
    listingUrl: "https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
  },
  subjects: {
    openai: { name: "openai-tools.zip", sha256: "1".repeat(64), bytes: 10 },
    openaiSkillsOnly: {
      name: "openai-skills-only.zip",
      sha256: "3".repeat(64),
      bytes: 11,
    },
    portable: { name: "portable.zip", sha256: "2".repeat(64), bytes: 20 },
  },
  differences: [],
};

assert.match(
  releaseRecoverySubjectErrors(
    { ...releaseSubjects, releaseVersion: "0.31.0" },
    {
      ...structuredClone(multiProfileSubjects),
      releaseVersion: "0.31.0",
      sourceRevision: { ...releaseSubjects.sourceRevision, commit: recoveryCandidateSha },
    },
  ).join(";"),
  /subject schema does not match release tag profile/u,
  "a current three-profile candidate cannot be substituted for a historical schema-1 recovery subject",
);

assert.deepEqual(
  releaseRecoverySubjectErrors(multiProfileSubjects, {
    ...structuredClone(multiProfileSubjects),
    sourceRevision: { ...multiProfileSubjects.sourceRevision, commit: recoveryCandidateSha },
  }),
  [],
  "v0.32+ recovery requires matching complete three-ZIP subject membership",
);

assert.match(
  releaseRecoverySubjectErrors(multiProfileSubjects, {
    ...structuredClone(multiProfileSubjects),
    subjects: {
      ...multiProfileSubjects.subjects,
      openai: { ...multiProfileSubjects.subjects.openai, name: "openai-skills-only.zip" },
    },
  }).join(";"),
  /OpenAI subject name does not match/u,
  "swapped modern archive names fail closed",
);

assert.match(
  releaseRecoverySubjectErrors(multiProfileSubjects, {
    ...structuredClone(multiProfileSubjects),
    subjects: {
      openai: multiProfileSubjects.subjects.openai,
      portable: multiProfileSubjects.subjects.portable,
    },
  }).join(";"),
  /subject membership does not match/u,
  "a missing modern profile fails closed",
);

assert.throws(
  () =>
    verifyReleaseRecoverySubjects([
      "--origin-sha",
      recoveryOriginSha,
      "--candidate-sha",
      recoveryCandidateSha,
      "--release-version",
      "0.21.0",
      "--plugin-version",
      "1.1.0",
      "--archive-profile",
      "zip-store-v1",
    ]),
  /Usage: verify-release-recovery-subjects/u,
  "missing artifact directories must fail instead of resolving to the working directory",
);

const recoverySubjectFixture = fs.mkdtempSync(
  path.join(os.tmpdir(), "agent-skills-release-recovery-subjects-"),
);

try {
  const originDirectory = path.join(recoverySubjectFixture, "origin");
  const candidateDirectory = path.join(recoverySubjectFixture, "candidate");
  fs.mkdirSync(originDirectory, { recursive: true });
  fs.mkdirSync(candidateDirectory, { recursive: true });

  const archiveBytes = {
    "openai.zip": Buffer.from("exact hosted openai zip bytes"),
    "portable.zip": Buffer.from("exact hosted portable zip bytes"),
  };

  const subjects = {};

  for (const [archive, bytes] of Object.entries(archiveBytes)) {
    fs.writeFileSync(path.join(originDirectory, archive), bytes);
    fs.writeFileSync(path.join(candidateDirectory, archive), bytes);
    subjects[archive] = {
      name: archive,
      sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
    };
  }

  const originDocument = {
    ...structuredClone(releaseSubjects),
    subjects: {
      openai: subjects["openai.zip"],
      portable: subjects["portable.zip"],
    },
  };

  const candidateDocument = {
    ...structuredClone(originDocument),
    sourceRevision: {
      ...originDocument.sourceRevision,
      commit: recoveryCandidateSha,
    },
  };

  writeJson(originDirectory, "release-subject.json", originDocument);
  writeJson(candidateDirectory, "release-subject.json", candidateDocument);

  const recoverySubjectArguments = [
    "--origin-dir",
    originDirectory,
    "--candidate-dir",
    candidateDirectory,
    "--origin-sha",
    recoveryOriginSha,
    "--candidate-sha",
    recoveryCandidateSha,
    "--release-version",
    "0.21.0",
    "--plugin-version",
    "1.1.0",
    "--archive-profile",
    "zip-store-v1",
  ];

  assert.doesNotThrow(() => verifyReleaseRecoverySubjects(recoverySubjectArguments));
  fs.writeFileSync(path.join(candidateDirectory, "openai.zip"), "different candidate bytes");
  assert.throws(
    () => verifyReleaseRecoverySubjects(recoverySubjectArguments),
    /openai\.zip.*differs|sha256 does not match/u,
  );
} finally {
  fs.rmSync(recoverySubjectFixture, { recursive: true, force: true });
}

const multiProfileRecoveryFixture = fs.mkdtempSync(
  path.join(os.tmpdir(), "agent-skills-multi-profile-recovery-subjects-"),
);

try {
  const originDirectory = path.join(multiProfileRecoveryFixture, "origin");
  const candidateDirectory = path.join(multiProfileRecoveryFixture, "candidate");
  fs.mkdirSync(originDirectory, { recursive: true });
  fs.mkdirSync(candidateDirectory, { recursive: true });
  const subjects = {};

  for (const archive of ["openai-tools.zip", "openai-skills-only.zip", "portable.zip"]) {
    const bytes = Buffer.from(`hosted exact bytes for ${archive}`);

    for (const directory of [originDirectory, candidateDirectory]) {
      fs.writeFileSync(path.join(directory, archive), bytes);
    }

    subjects[archive] = {
      name: archive,
      sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
      bytes: bytes.length,
    };
  }

  const originDocument = {
    ...structuredClone(multiProfileSubjects),
    subjects: {
      openai: subjects["openai-tools.zip"],
      openaiSkillsOnly: subjects["openai-skills-only.zip"],
      portable: subjects["portable.zip"],
    },
    sourceRevision: { ...multiProfileSubjects.sourceRevision, commit: recoveryOriginSha },
  };

  const candidateDocument = {
    ...structuredClone(originDocument),
    sourceRevision: { ...originDocument.sourceRevision, commit: recoveryCandidateSha },
  };

  writeJson(originDirectory, "release-subject.json", originDocument);
  writeJson(candidateDirectory, "release-subject.json", candidateDocument);

  const args = [
    "--origin-dir",
    originDirectory,
    "--candidate-dir",
    candidateDirectory,
    "--origin-sha",
    recoveryOriginSha,
    "--candidate-sha",
    recoveryCandidateSha,
    "--release-version",
    "0.32.0",
    "--plugin-version",
    "1.19.6",
    "--archive-profile",
    "zip-store-v1",
  ];

  assert.doesNotThrow(
    () => verifyReleaseRecoverySubjects(args),
    "a complete v0.32+ three-ZIP recovery subject passes",
  );
  fs.rmSync(path.join(candidateDirectory, "openai-skills-only.zip"));
  assert.throws(
    () => verifyReleaseRecoverySubjects(args),
    /archive is missing|differs between origin and replacement/u,
    "a missing modern profile archive fails closed",
  );
} finally {
  fs.rmSync(multiProfileRecoveryFixture, { recursive: true, force: true });
}

const releaseWatermark = releaseStateChangedAt(
  {
    published_at: "2026-08-26T12:00:00Z",
    updated_at: "2026-08-26T12:01:00Z",
    assets: [
      {
        name: "openai.zip",
        created_at: "2026-08-26T12:02:00Z",
        updated_at: null,
      },
      {
        name: "portable.zip",
        created_at: "2026-08-26T12:00:30Z",
        updated_at: null,
      },
    ],
  },
  ["openai.zip", "portable.zip"],
);

assert.equal(releaseWatermark, "2026-08-26T12:02:00.000Z");

const evidenceRun = {
  displayTitle: "Post-release Evidence · v0.21.0",
  event: "workflow_dispatch",
  headBranch: "main",
  status: "completed",
  conclusion: "success",
  createdAt: releaseWatermark,
};

assert.equal(
  evidenceRunCoversRelease(evidenceRun, releaseWatermark, {
    requireSuccess: true,
  }),
  false,
  "evidence created in the same timestamp second must not cover a release update",
);

assert.equal(
  evidenceRunCoversRelease(
    { ...evidenceRun, createdAt: "2026-08-26T12:02:01Z" },
    releaseWatermark,
    { requireSuccess: true },
  ),
  true,
);

const failedRetry = {
  ...evidenceRun,
  status: "completed",
  conclusion: "failure",
  createdAt: "2026-08-26T12:04:00Z",
};

const successfulEvidence = {
  ...evidenceRun,
  createdAt: "2026-08-26T12:03:00Z",
};

assert.equal(
  selectPostReleaseEvidenceRun([successfulEvidence, failedRetry], "v0.21.0"),
  failedRetry,
  "reconciliation observes the newest dispatch even when that retry failed",
);

assert.equal(
  selectPostReleaseEvidenceRun([successfulEvidence, failedRetry], "v0.21.0", {
    requireSuccess: true,
  }),
  successfulEvidence,
  "handoff selects the newest successful exact-tag evidence run",
);

console.log("Release Please, release-impact, workflow, and management fixtures passed.");
