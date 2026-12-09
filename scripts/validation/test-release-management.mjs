import { approvalRunErrors, mainCandidateContainmentErrors } from "../lib/release-approval.mjs";
import {
  missingReleasePleaseLifecycleLabels,
  RELEASE_PLEASE_LIFECYCLE_LABELS,
  successfulMainValidateRun,
  successfulPullRequestValidateRun,
} from "../lib/release-validation-runs.mjs";
import { releaseRecoverySubjectErrors } from "../lib/release-recovery-subjects.mjs";
import {
  automatedReleaseVersionSupported,
  FIRST_AUTOMATED_RELEASE_VERSION,
} from "../lib/release-please-version.mjs";
import { releasePleasePullRequestOwnershipErrors } from "../lib/release-please-ownership.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  changelogReleaseOrder,
  changelogReleaseVersions,
  extractChangelogReleaseNotes,
  removeChangelogReleaseSection,
  splitChangelogSections,
} from "../lib/release-changelog.mjs";
import {
  PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS,
  PRE_PUBLICATION_RECOVERY_MAX_COMMITS,
  PRE_PUBLICATION_RECOVERY_PATHS,
  prePublicationRecoveryErrors,
  releaseRecoveryComparisonErrors,
} from "../lib/release-management.mjs";
import {
  evidenceRunCoversRelease,
  releaseStateChangedAt,
  selectPostReleaseEvidenceRun,
} from "../lib/post-release-evidence.mjs";
import {
  GENERATED_RELEASE_FILES,
  generatedReleasePullRequestForCommit,
  isGeneratedReleaseMerge,
} from "../lib/release-please.mjs";
import { runCli as verifyReleaseRecoverySubjects } from "../release/verify-release-recovery-subjects.mjs";
import { recoverySubjectSetForVersion } from "../release/verify-prepublication-release-recovery.mjs";
import { runSelectedProfileImpactChecks } from "./release-profile-impact-fixtures.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const releaseImpactScript = path.join(repositoryRoot, "scripts/release/check-release-intent.mjs");
const releaseValidationScript = path.join(repositoryRoot, "scripts/release/validate-release.mjs");

const triggerClassifier = path.join(
  repositoryRoot,
  "scripts/release/classify-release-please-trigger.mjs",
);

function read(relative) {
  return fs.readFileSync(path.join(repositoryRoot, relative), "utf-8");
}

function occurrences(text, pattern) {
  return [...text.matchAll(pattern)].length;
}

function writeJson(root, relative, value) {
  fs.mkdirSync(path.dirname(path.join(root, relative)), { recursive: true });
  fs.writeFileSync(path.join(root, relative), `${JSON.stringify(value, null, 2)}\n`);
}

function git(root, args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf-8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trimEnd();
}

function createReleaseFixture({
  manifest = true,
  skillVersion = "0.1.0",
  skillInternal = false,
  validateSkillsStub = false,
} = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-skills-release-management-"));
  fs.mkdirSync(path.join(root, "skills/test/demo/references"), {
    recursive: true,
  });
  fs.writeFileSync(
    path.join(root, "skills/test/demo/SKILL.md"),
    [
      "---",
      "name: demo",
      "description: Test fixture",
      "metadata:",
      ...(skillVersion === null ? [] : [`  version: "${skillVersion}"`]),
      ...(skillInternal ? ["  internal: true"] : []),
      "---",
      "",
      "# Demo",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(path.join(root, "skills/test/demo/references/note.md"), "baseline\n");
  fs.writeFileSync(path.join(root, "README.md"), "fixture\n");
  fs.writeFileSync(
    path.join(root, "CHANGELOG.md"),
    [
      "# Changelog",
      "",
      "## Unreleased",
      "",
      "### Added",
      "",
      "## v0.20.1 - 2026-08-25",
      "",
      "### Fixed",
      "",
      "- Baseline.",
      "",
    ].join("\n"),
  );
  const packageJson = { name: "fixture", version: "0.20.1" };

  if (validateSkillsStub) {
    packageJson.scripts = { "validate:skills": "node validate-skills-fixture.mjs" };
    // The fixture isolates release validation; full repository skill-catalog validation is out of scope here.
    fs.writeFileSync(
      path.join(root, "validate-skills-fixture.mjs"),
      [
        "import fs from 'node:fs';",
        "if (!fs.existsSync('skills/test/demo/SKILL.md')) process.exit(1);",
        "console.log('Fixture skill-validator boundary passed.');",
        "",
      ].join("\n"),
    );
    // The release validator resolves its impact child from cwd; forward to the maintained validator.
    const fixtureImpactScript = path.join(root, "scripts/release/check-release-intent.mjs");
    fs.mkdirSync(path.dirname(fixtureImpactScript), { recursive: true });
    fs.writeFileSync(
      fixtureImpactScript,
      `import ${JSON.stringify(pathToFileURL(releaseImpactScript).href)};\n`,
    );
  }

  writeJson(root, "package.json", packageJson);

  if (manifest) writeJson(root, ".release-please-manifest.json", { ".": "0.20.1" });
  writeJson(root, "plugins/stark-ai-developer.source.json", {
    version: "1.0.0",
    skills: [{ name: "demo", source: "skills/test/demo" }],
    outputs: { openaiArchive: "dist/openai/stark-ai-developer-tools-1.0.0.zip" },
    openai: {
      activeProfile: "new-remote",
      profiles: {
        "existing-skills-only": { transport: "none", listingUrl: "https://example.invalid/skills" },
        "new-remote": {
          pluginId: "stark-ai-developer-tools",
          version: "1.0.0",
          transport: "http",
          url: "https://example.invalid/mcp",
          listingUrl: "https://example.invalid/tools",
        },
      },
      releaseProfiles: ["existing-skills-only", "new-remote"],
    },
  });
  git(root, ["init", "--quiet"]);
  git(root, ["config", "user.name", "Release Test"]);
  git(root, ["config", "user.email", "release-test@example.invalid"]);
  git(root, ["add", "."]);
  git(root, ["commit", "--quiet", "-m", "fixture baseline"]);

  return { root, base: git(root, ["rev-parse", "HEAD"]) };
}

function runImpact(root, base) {
  const outputPath = path.join(root, "release-impact-output");
  fs.rmSync(outputPath, { force: true });

  const result = spawnSync(
    process.execPath,
    [releaseImpactScript, "--base-ref", base, "--github-output"],
    {
      cwd: root,
      encoding: "utf-8",
      env: { ...process.env, GITHUB_OUTPUT: outputPath },
    },
  );

  if (result.error) throw result.error;

  const output = fs.existsSync(outputPath)
    ? Object.fromEntries(
        fs
          .readFileSync(outputPath, "utf-8")
          .trim()
          .split("\n")
          .filter(Boolean)
          .map((line) => {
            const separator = line.indexOf("=");

            return [line.slice(0, separator), line.slice(separator + 1)];
          }),
      )
    : {};

  return { ...result, githubOutput: output };
}

function runReleaseValidation(root, base, version) {
  const result = spawnSync(
    process.execPath,
    [releaseValidationScript, "--base-ref", base, "--version", version],
    { cwd: root, encoding: "utf-8" },
  );

  if (result.error) throw result.error;

  return result;
}

function releaseChangelog(version, { afterBaseline = false, preamble = "# Changelog" } = {}) {
  const section = [
    `## [${version}](https://github.com/fixture/repo/compare/v0.20.1...v${version}) (2026-08-26)`,
    "",
    "### Features",
    "",
    "* add release automation",
    "",
  ];

  const baseline = ["## v0.20.1 - 2026-08-25", "", "### Fixed", "", "- Baseline.", ""];

  return [
    preamble,
    "",
    "## Unreleased",
    "",
    "### Added",
    "",
    ...(afterBaseline ? [...baseline, ...section] : [...section, ...baseline]),
  ].join("\n");
}

function prepareGeneratedRelease(root, version = "0.21.0", options = {}) {
  const rootPackage = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
  rootPackage.version = version;
  if (options.packageExtra) rootPackage.scripts = { unexpected: "true" };
  writeJson(root, "package.json", rootPackage);
  const manifest = { ".": version };
  if (options.manifestExtra) manifest.unexpected = version;
  writeJson(root, ".release-please-manifest.json", manifest);
  fs.writeFileSync(path.join(root, "CHANGELOG.md"), releaseChangelog(version, options));
}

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
assert.equal(config["pull-request-title-pattern"], "chore(release): release ${version}");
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

const mixedChangelog = [
  "# Changelog",
  "",
  "## Unreleased",
  "",
  "### Added",
  "",
  "## [0.21.0](https://github.com/example/repo/compare/v0.20.1...v0.21.0) (2026-08-26)",
  "",
  "### Features",
  "",
  "* add release automation",
  "",
  "## v0.20.1 - 2026-08-25",
  "",
  "### Fixed",
  "",
  "- Baseline.",
  "",
].join("\n");
assert.deepEqual([...changelogReleaseVersions(mixedChangelog)], ["0.21.0", "0.20.1"]);
assert.match(extractChangelogReleaseNotes(mixedChangelog, "0.21.0"), /release automation/u);
assert.match(extractChangelogReleaseNotes(mixedChangelog, "0.20.1"), /Baseline/u);
assert.ok(splitChangelogSections(mixedChangelog).has("Unreleased"));
assert.deepEqual(changelogReleaseOrder(mixedChangelog), ["0.21.0", "0.20.1"]);
assert.equal(
  removeChangelogReleaseSection(releaseChangelog("0.21.0"), "0.21.0"),
  [
    "# Changelog",
    "",
    "## Unreleased",
    "",
    "### Added",
    "",
    "## v0.20.1 - 2026-08-25",
    "",
    "### Fixed",
    "",
    "- Baseline.",
    "",
  ].join("\n"),
);
assert.equal(automatedReleaseVersionSupported("0.20.2"), false);
assert.equal(automatedReleaseVersionSupported(FIRST_AUTOMATED_RELEASE_VERSION), true);

const githubNotes = [
  "## What's Changed",
  "* Add capability advice by @contributor in https://github.com/example/repo/pull/90",
  "",
  "## New Contributors",
  "* @contributor made their first contribution.",
  "",
  "**Full Changelog**: https://github.com/example/repo/compare/v0.22.0...v0.23.0",
].join("\n");
const githubBaseline = [
  "# Changelog",
  "",
  "## Unreleased",
  "",
  "## Maintenance notes",
  "Preserve these unreleased notes.",
  "",
  "## v0.22.0 - 2026-09-08",
  "",
  "## What's Changed",
  "* Preserve the previous release byte-for-byte.",
  "",
].join("\n");
const githubReleaseSection = `## 0.23.0 (2026-09-25)\n\n${githubNotes}\n\n`;
const githubChangelog = githubBaseline.replace("## v0.22.0", `${githubReleaseSection}## v0.22.0`);
assert.equal(extractChangelogReleaseNotes(githubChangelog, "0.23.0"), githubNotes);
assert.equal(removeChangelogReleaseSection(githubChangelog, "0.23.0"), githubBaseline);
assert.deepEqual(changelogReleaseOrder(githubChangelog), ["0.23.0", "0.22.0"]);
assert.deepEqual([...changelogReleaseVersions(githubChangelog)], ["0.23.0", "0.22.0"]);
assert.equal(
  splitChangelogSections(githubChangelog).get("Unreleased"),
  splitChangelogSections(githubBaseline).get("Unreleased"),
);
assert.equal(
  splitChangelogSections(githubChangelog).get("0.22.0"),
  splitChangelogSections(githubBaseline).get("0.22.0"),
);
assert.equal(removeChangelogReleaseSection(githubChangelog, "0.24.0"), null);
assert.equal(removeChangelogReleaseSection(githubChangelog + githubReleaseSection, "0.23.0"), null);

assert.equal(
  isGeneratedReleaseMerge({
    changedFiles: [...GENERATED_RELEASE_FILES].reverse(),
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

runSelectedProfileImpactChecks({ createReleaseFixture, runImpact, git });

const missingBumpFixture = createReleaseFixture();
try {
  fs.writeFileSync(
    path.join(missingBumpFixture.root, "skills/test/demo/references/note.md"),
    "changed without a version bump\n",
  );
  const result = runImpact(missingBumpFixture.root, missingBumpFixture.base);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /metadata\.version must increase/u);
  assert.match(result.stderr, /plugin.*must increase its version/iu);
} finally {
  fs.rmSync(missingBumpFixture.root, { recursive: true, force: true });
}

const openAiProfileOnlyFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    openAiProfileOnlyFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.openai.profiles["new-remote"].version = "1.0.1";
  descriptor.openai.profiles["new-remote"].description = "Updated remote profile";
  descriptor.outputs.openaiArchive = "dist/openai/stark-ai-developer-tools-1.0.1.zip";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(openAiProfileOnlyFixture.root, openAiProfileOnlyFixture.base);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.githubOutput.contract_kind, "feature");
} finally {
  fs.rmSync(openAiProfileOnlyFixture.root, { recursive: true, force: true });
}

const combinedProfileAndSkillMissingCommonBumpFixture = createReleaseFixture();
try {
  const skillPath = path.join(
    combinedProfileAndSkillMissingCommonBumpFixture.root,
    "skills/test/demo/SKILL.md",
  );
  fs.writeFileSync(
    skillPath,
    fs.readFileSync(skillPath, "utf-8").replace('version: "0.1.0"', 'version: "0.1.1"'),
  );
  const descriptorPath = path.join(
    combinedProfileAndSkillMissingCommonBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.openai.profiles["new-remote"].version = "1.0.1";
  descriptor.openai.profiles["new-remote"].description = "Updated with a bundled skill";
  descriptor.outputs.openaiArchive = "dist/openai/stark-ai-developer-tools-1.0.1.zip";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    combinedProfileAndSkillMissingCommonBumpFixture.root,
    combinedProfileAndSkillMissingCommonBumpFixture.base,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/stark-ai-developer\.source\.json version must increase/u);
} finally {
  fs.rmSync(combinedProfileAndSkillMissingCommonBumpFixture.root, { recursive: true, force: true });
}

const combinedProfileAndSkillBumpedFixture = createReleaseFixture();
try {
  const skillPath = path.join(
    combinedProfileAndSkillBumpedFixture.root,
    "skills/test/demo/SKILL.md",
  );
  fs.writeFileSync(
    skillPath,
    fs.readFileSync(skillPath, "utf-8").replace('version: "0.1.0"', 'version: "0.1.1"'),
  );
  const descriptorPath = path.join(
    combinedProfileAndSkillBumpedFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.version = "1.0.1";
  descriptor.openai.profiles["new-remote"].version = "1.0.1";
  descriptor.openai.profiles["new-remote"].description = "Updated with a bundled skill";
  descriptor.outputs.openaiArchive = "dist/openai/stark-ai-developer-tools-1.0.1.zip";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    combinedProfileAndSkillBumpedFixture.root,
    combinedProfileAndSkillBumpedFixture.base,
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
} finally {
  fs.rmSync(combinedProfileAndSkillBumpedFixture.root, { recursive: true, force: true });
}

const openAiProfileMissingBumpFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    openAiProfileMissingBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.openai.profiles["new-remote"].description = "Changed without a profile version bump";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    openAiProfileMissingBumpFixture.root,
    openAiProfileMissingBumpFixture.base,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /OpenAI profile new-remote version must increase/u);
} finally {
  fs.rmSync(openAiProfileMissingBumpFixture.root, { recursive: true, force: true });
}

const sharedDescriptorMissingBumpFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    sharedDescriptorMissingBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.skills.push({ name: "second", source: "skills/test/second" });
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    sharedDescriptorMissingBumpFixture.root,
    sharedDescriptorMissingBumpFixture.base,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/stark-ai-developer\.source\.json version must increase/u);
} finally {
  fs.rmSync(sharedDescriptorMissingBumpFixture.root, { recursive: true, force: true });
}

const profileSelectorMissingBumpFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    profileSelectorMissingBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.openai.activeProfile = "existing-skills-only";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    profileSelectorMissingBumpFixture.root,
    profileSelectorMissingBumpFixture.base,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/stark-ai-developer\.source\.json version must increase/u);
} finally {
  fs.rmSync(profileSelectorMissingBumpFixture.root, { recursive: true, force: true });
}

const releaseProfileSetMissingBumpFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    releaseProfileSetMissingBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.openai.releaseProfiles = ["existing-skills-only"];
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(
    releaseProfileSetMissingBumpFixture.root,
    releaseProfileSetMissingBumpFixture.base,
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/stark-ai-developer\.source\.json version must increase/u);
} finally {
  fs.rmSync(releaseProfileSetMissingBumpFixture.root, { recursive: true, force: true });
}

const archiveOnlyMissingBumpFixture = createReleaseFixture();
try {
  const descriptorPath = path.join(
    archiveOnlyMissingBumpFixture.root,
    "plugins/stark-ai-developer.source.json",
  );
  const descriptor = JSON.parse(fs.readFileSync(descriptorPath, "utf-8"));
  descriptor.outputs.openaiArchive = "dist/openai/unrelated-archive-1.0.0.zip";
  fs.writeFileSync(descriptorPath, `${JSON.stringify(descriptor, null, 2)}\n`);
  const result = runImpact(archiveOnlyMissingBumpFixture.root, archiveOnlyMissingBumpFixture.base);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/stark-ai-developer\.source\.json version must increase/u);
} finally {
  fs.rmSync(archiveOnlyMissingBumpFixture.root, { recursive: true, force: true });
}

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

const appId = 12345;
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
    id: 67890,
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
  databaseId: 123456,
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
  databaseId: 123455,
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
  recoveryComparison.files.map((file) => file.filename).sort(),
  [...PRE_PUBLICATION_RECOVERY_PATHS].sort(),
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
      commits: Array.from({ length: PRE_PUBLICATION_RECOVERY_MAX_COMMITS }, (_, index) => ({
        sha: String(index + 1).repeat(40),
      })).concat({ sha: recoveryCandidateSha }),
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

const releasePleaseWorkflow = read(".github/workflows/release-please.yml");
const validateWorkflow = read(".github/workflows/validate.yml");
const publishWorkflow = read(".github/workflows/publish-release.yml");
const evidenceWorkflow = read(".github/workflows/post-release-evidence.yml");
const candidateVerifier = read("scripts/release/verify-main-release-candidate.mjs");
const releaseProvenanceVerifier = read("scripts/release/verify-release-please-merge.mjs");
const recoveryVerifier = read("scripts/release/verify-prepublication-release-recovery.mjs");
const recoverySubjectVerifier = read("scripts/release/verify-release-recovery-subjects.mjs");
const actionlintConfig = read(".github/actionlint.yaml");
const formatIgnore = read(".oxfmtignore");
assert.match(recoveryVerifier, /subject_set: result\.subjectSet/u);
assert.match(
  publishWorkflow,
  /recovery_subject_set: \$\{\{ steps\.release-recovery\.outputs\.subject_set \}\}/u,
);
assert.match(publishWorkflow, /name: openai\.zip[\s\S]*recovery_subject_set == 'legacy'/u);
assert.match(
  publishWorkflow,
  /name: openai-tools\.zip[\s\S]*recovery_subject_set == 'multi-profile'/u,
);
assert.match(recoverySubjectVerifier, /releaseAssetNamesForTag\(`v\$\{releaseVersion\}`\)/u);
assert.match(
  formatIgnore,
  /^CHANGELOG\.md$/mu,
  "the Release Please-owned root changelog must remain outside formatter ownership",
);
assert.match(releasePleaseWorkflow, /actions\/create-github-app-token@v3/u);
assert.match(releasePleaseWorkflow, /client-id: \$\{\{ vars\.RELEASE_PLEASE_APP_CLIENT_ID \}\}/u);
assert.doesNotMatch(releasePleaseWorkflow, /^\s+app-id:/mu);
assert.match(actionlintConfig, /actionlint 1\.7\.12 embeds the pre-client-id v3 metadata/u);
assert.equal(
  occurrences(actionlintConfig, /missing input "app-id" which is required/gu),
  2,
  "the temporary actionlint exception must stay scoped to the two token workflows",
);
assert.equal(
  occurrences(actionlintConfig, /input "client-id" is not defined/gu),
  2,
  "the temporary actionlint exception must stay scoped to the two token workflows",
);
for (const permission of ["contents", "pull-requests", "issues"]) {
  assert.match(releasePleaseWorkflow, new RegExp(`permission-${permission}: write`, "u"));
}
assert.match(releasePleaseWorkflow, /googleapis\/release-please-action@v5/u);
assert.match(releasePleaseWorkflow, /classify-release-please-trigger\.mjs --github-output/u);
assert.match(releasePleaseWorkflow, /id: release-config/u);
assert.match(
  releasePleaseWorkflow,
  /echo "config_file=release-please-config\.v0\.21\.0\.json" >> "\$GITHUB_OUTPUT"/u,
);
assert.match(
  releasePleaseWorkflow,
  /config-file: \$\{\{ steps\.release-config\.outputs\.config_file \}\}/u,
);
assert.doesNotMatch(releasePleaseWorkflow, /^\s+release-as:/mu);
assert.match(releasePleaseWorkflow, /fetch-depth: 0/u);
assert.match(releasePleaseWorkflow, /ref: \$\{\{ github\.sha \}\}/u);
assert.match(releasePleaseWorkflow, /git fetch --no-tags --depth=1 origin "\$\{BEFORE_SHA\}"/u);
assert.match(releasePleaseWorkflow, /Verify trusted protected-main source/u);
assert.match(releasePleaseWorkflow, /expected_workflow_ref=.*release-please\.yml/u);
assert.match(releasePleaseWorkflow, /branches\/main" --jq '\.protected'/u);
assert.ok(
  releasePleaseWorkflow.indexOf("Verify trusted protected-main source") <
    releasePleaseWorkflow.indexOf("actions/create-github-app-token@v3") &&
    releasePleaseWorkflow.indexOf("classify-release-please-trigger.mjs") <
      releasePleaseWorkflow.indexOf("actions/create-github-app-token@v3"),
  "trusted main and merged release PRs must be verified before creating a write token",
);

assert.equal(occurrences(validateWorkflow, /^\s+archive: false$/gmu), 4);
for (const asset of [
  "openai-skills-only.zip",
  "openai-tools.zip",
  "portable.zip",
  "release-subject.json",
]) {
  assert.match(validateWorkflow, new RegExp(`name: ${asset.replace(".", "\\.")}`, "u"));
}
assert.equal(occurrences(publishWorkflow, /actions\/download-artifact@v8/gu), 15);
assert.equal(occurrences(publishWorkflow, /^\s+skip-decompress: true$/gmu), 15);
assert.match(publishWorkflow, /^\s+environment: release$/mu);
assert.match(publishWorkflow, /^\s+RELEASE_ENVIRONMENT: release$/mu);
assert.doesNotMatch(publishWorkflow, /mark_latest|mark-latest/u);
assert.match(
  publishWorkflow,
  /release_candidate: \$\{\{ \(steps\.release-intent\.outputs\.contract_kind == 'release-pr' && steps\.release-provenance\.outputs\.authorized == 'true'\) \|\| steps\.release-recovery\.outputs\.authorized == 'true' \}\}/u,
);
assert.match(publishWorkflow, /candidate_sha: \$\{\{ github\.sha \}\}/u);
assert.match(
  publishWorkflow,
  /run-name: \$\{\{ inputs\.recovery_release_sha != '' && format\('Publish Release · recovery \{0\}', inputs\.recovery_release_sha\) \|\| 'Publish Release' \}\}/u,
);
assert.match(publishWorkflow, /^\s+recovery_release_sha:$/mu);
assert.match(publishWorkflow, /verify-prepublication-release-recovery\.mjs/u);
assert.match(publishWorkflow, /verify-release-recovery-subjects\.mjs/u);
assert.match(publishWorkflow, /origin_validate_run_id/u);
assert.match(publishWorkflow, /release-origin-subjects/u);
assert.match(publishWorkflow, /subject_set: \$\{\{ steps\.version\.outputs\.subject_set \}\}/u);
assert.match(publishWorkflow, /Attest legacy release subjects[\s\S]*release-subjects\/openai\.zip/u);
assert.match(
  publishWorkflow,
  /Verify legacy release attestations[\s\S]*release-subjects\/openai\.zip/u,
);
assert.match(publishWorkflow, /sha256sum release-subjects\/openai\.zip/u);
assert.match(publishWorkflow, /Reconcile historical OpenAI handoff[\s\S]*legacy-openai-handoff/u);
assert.match(
  publishWorkflow,
  /Verify complete historical OpenAI handoff[\s\S]*subject_set == 'legacy'/u,
);
assert.match(
  publishWorkflow,
  /ref: \$\{\{ needs\.publication-trigger\.outputs\.candidate_sha \}\}/u,
);
assert.equal(occurrences(publishWorkflow, /verify-main-release-candidate\.mjs/gu), 2);
assert.equal(
  occurrences(publishWorkflow, /bun exec "pnpm run release:notes > release-notes\.md"/gu),
  2,
);
assert.doesNotMatch(
  publishWorkflow,
  /node scripts\/release\/print-release-notes\.mjs > release-notes\.md/u,
);
assert.doesNotMatch(publishWorkflow, /main advanced after release readiness/u);
assert.match(candidateVerifier, /branches\/main/u);
assert.match(candidateVerifier, /compare\/\$\{candidateSha\}\.\.\.\$\{mainSha\}/u);
assert.match(candidateVerifier, /mainCandidateContainmentErrors/u);
assert.match(
  publishWorkflow,
  /pnpm run release:intent -- \\\n\s+--base-ref "\$\{base_sha\}" \\\n\s+--head-ref "\$\{GITHUB_SHA\}" \\\n\s+--github-output/u,
);
assert.match(
  publishWorkflow,
  /release-readiness:\n\s+needs: publication-trigger\n\s+if: \$\{\{ needs\.publication-trigger\.outputs\.readiness_required == 'true' \}\}/u,
);
assert.match(publishWorkflow, /verify-release-please-merge\.mjs/u);
assert.match(publishWorkflow, /--expected-app-id "\$EXPECTED_APP_ID"/u);
assert.match(recoveryVerifier, /PRE_PUBLICATION_RECOVERY_IMMUTABLE_PATHS/u);
assert.match(recoveryVerifier, /releases\/tags\/\$\{tag\}/u);
assert.match(recoveryVerifier, /git\/ref\/tags\/\$\{tag\}/u);
assert.match(recoveryVerifier, /--workflow",\s+"validate\.yml"/u);
assert.doesNotMatch(
  recoveryVerifier,
  /compare\/\$\{candidateSha\}\.\.\.\$\{branch\?\.commit\?\.sha\}\?per_page=/u,
  "approval containment must use GitHub's unpaginated comparison head guarantee",
);
assert.doesNotMatch(recoveryVerifier, /reconcile-github-release|release create|git push/u);
assert.match(recoverySubjectVerifier, /readFileSync\(left\)\.equals\(fs\.readFileSync\(right\)\)/u);
assert.match(recoverySubjectVerifier, /validateReleaseSubjectFile/u);
assert.doesNotMatch(releaseProvenanceVerifier, /ghJson\(`apps\//u);
assert.doesNotMatch(publishWorkflow, /gh api "apps\/\$\{APP_SLUG\}"/u);
assert.match(publishWorkflow, /Publication mutation supports only v0\.21\.0 and newer releases/u);
assert.match(
  publishWorkflow,
  /always\(\) && steps\.reconciliation-apply\.outputs\.post_release_dispatch_required == 'true'/u,
);
const readiness = publishWorkflow.split("\n  publish:")[0];
assert.doesNotMatch(readiness, /^\s+(?:contents|actions|attestations|id-token): write$/mu);
assert.doesNotMatch(readiness, /actions\/attest@|reconcile-github-release\.mjs apply/u);
const publishJob = publishWorkflow.split("\n  publish:")[1].split("\n  release-completion:")[0];
const completionJob = publishWorkflow.split("\n  release-completion:")[1];
const environmentCheckIndex = publishJob.indexOf("check-release-environment.mjs");
assert.ok(environmentCheckIndex >= 0, "publish must preflight the protected environment");
assert.ok(environmentCheckIndex < publishJob.indexOf("pnpm/setup@v3"));
assert.ok(environmentCheckIndex < publishJob.indexOf("pnpm install"));
assert.ok(environmentCheckIndex < publishJob.indexOf("actions/attest@v4"));
assert.ok(environmentCheckIndex < publishJob.indexOf("reconcile-github-release.mjs apply"));
assert.match(publishJob, /persist-credentials: false/u);
assert.match(publishJob, /--ignore-scripts/u);
assert.match(publishJob, /^\s+artifact-metadata: write$/mu);
assert.match(
  publishJob,
  /if: \$\{\{ needs\.release-readiness\.outputs\.subject_set == 'multi-profile' && steps\.reconciliation\.outputs\.attestation_verification_required == 'true' \}\}/u,
);
assert.match(
  publishJob,
  /subject_set == 'legacy' && steps\.reconciliation\.outputs\.attestation_verification_required == 'true'/u,
);
assert.match(publishJob, /autorelease: tagged/u);
assert.match(publishJob, /autorelease%3A%20pending/u);
assert.match(publishJob, /permission-issues: write/u);
assert.match(publishJob, /client-id: \$\{\{ vars\.RELEASE_PLEASE_APP_CLIENT_ID \}\}/u);
assert.doesNotMatch(publishJob, /^\s+app-id:/mu);
assert.match(publishJob, /reconcile-openai-plugin-issue\.mjs apply/u);
assert.match(publishJob, /--subject-file release-subjects\/release-subject\.json/u);
assert.match(
  publishJob,
  /success\(\) && needs\.release-readiness\.outputs\.subject_set == 'multi-profile' && steps\.reconciliation-apply\.outputs\.release_published == 'true'/u,
);
assert.ok(
  publishJob.indexOf("Complete the generated release-PR lifecycle") <
    publishJob.indexOf("Reconcile OpenAI Tools handoff"),
  "the public handoff issue must follow release-PR lifecycle labels",
);
assert.match(publishJob, /id: openai-handoff/u);
assert.match(publishJob, /id: skills-only-handoff/u);
assert.match(publishJob, /id: legacy-openai-handoff/u);
assert.match(publishJob, /--profile new-remote/u);
assert.match(publishJob, /--profile existing-skills-only/u);
assert.match(publishJob, /--github-output "\$GITHUB_OUTPUT"/u);
for (const output of [
  "status",
  "reason",
  "plugin_version_changed",
  "issue_url",
  "issue_state",
  "marker",
]) {
  assert.match(publishJob, new RegExp(`steps\\.openai-handoff\\.outputs\\.${output}`, "u"));
  assert.match(publishJob, new RegExp(`steps\\.skills-only-handoff\\.outputs\\.${output}`, "u"));
}
assert.match(completionJob, /needs: \[publication-trigger, release-readiness, publish\]/u);
assert.match(completionJob, /if: \$\{\{ needs\.publish\.result == 'success' \}\}/u);
for (const permission of ["actions", "contents", "issues", "pull-requests"]) {
  assert.match(completionJob, new RegExp(`^\\s+${permission}: read$`, "mu"));
}
assert.doesNotMatch(completionJob, /^\s+\S+: write$/mu);
assert.doesNotMatch(completionJob, /^\s+environment:/mu);
assert.match(completionJob, /^\s+timeout-minutes: 12$/mu);
assert.match(completionJob, /verify-release-completion\.mjs/u);
assert.match(completionJob, /--profile new-remote/u);
assert.match(completionJob, /--profile existing-skills-only/u);
assert.match(completionJob, /--max-wait-seconds 600/u);
assert.match(completionJob, /--poll-interval-seconds 15/u);
assert.match(validateWorkflow, /Verify generated release-PR provenance/u);
assert.match(validateWorkflow, /verify-release-please-merge\.mjs/u);
assert.doesNotMatch(validateWorkflow.split("\nconcurrency:")[0], /issues: read/u);
assert.match(evidenceWorkflow, /^on:\n  workflow_dispatch:/mu);
assert.match(evidenceWorkflow, /^run-name: Post-release Evidence · \$\{\{ inputs\.tag \}\}$/mu);
assert.doesNotMatch(evidenceWorkflow, /release:\n\s+types:|release\.published/u);
assert.doesNotMatch(
  evidenceWorkflow,
  /gh api \\\n\s+--paginate \\\n\s+--slurp \\\n[\s\S]{0,240}--jq/u,
  "GitHub CLI rejects --slurp when the same api call also formats through --jq",
);
assert.match(
  evidenceWorkflow,
  /gh api \\\n\s+--paginate \\\n[\s\S]{0,240}\| \\\n\s+jq -s 'add \| map\(\.name\) \| sort'/u,
  "all GitHub API pages must become one sorted JSON asset-name array",
);

const managerScript = read("scripts/release/manage-release.mjs");
assert.match(read("scripts/release/release-status.mjs"), /tagName,isLatest,isDraft,publishedAt/u);
assert.doesNotMatch(read("scripts/release/release-status.mjs"), /tagName,isLatest,isDraft,publishedAt,url/u);
assert.match(managerScript, /repos\/\$\{repository\}\/releases\/latest/u);
assert.doesNotMatch(managerScript, /"assets,isLatest,isDraft,url"/u);
assert.match(read("scripts/release/release-handoff-archives.mjs"), /displayTitle,status,conclusion,headBranch,event,createdAt,url/u);
assert.match(managerScript, /postReleaseEvidenceTitle\(tag\)/u);
assert.match(read("scripts/release/release-handoff-archives.mjs"), /evidenceRunCoversRelease\(evidence, stateChangedAt/u);
assert.match(
  read("scripts/release/release-handoff-archives.mjs"),
  /selectPostReleaseEvidenceRun\(evidenceRuns, tag, \{ requireSuccess: true \}\)/u,
);
assert.match(read("scripts/release/release-handoff-archives.mjs"), /JSON\.stringify\(assetNames\) !== JSON\.stringify\(required\)/u);
assert.match(read("scripts/release/release-handoff-archives.mjs"), /tagIdentity\.annotated === true/u);
assert.match(read("scripts/release/release-handoff-archives.mjs"), /commit === tagIdentity\.commit/u);
assert.match(read("scripts/release/release-setup-check.mjs"), /\.github\/workflows\/publish-release\.yml/u);
assert.match(managerScript, /pending_deployments/u);
assert.match(read("scripts/release/release-setup-check.mjs"), /repos\/\$\{repository\}\/labels\?per_page=100/u);
assert.match(read("scripts/release/release-setup-check.mjs"), /Release Please lifecycle labels are missing/u);
assert.match(read("scripts/release/release-setup-check.mjs"), /RELEASE_PLEASE_APP_CLIENT_ID", "token creation"/u);
assert.match(read("scripts/release/release-setup-check.mjs"), /RELEASE_PLEASE_APP_ID", "release provenance"/u);
assert.match(read("scripts/release/release-completion-github.mjs"), /"--method", "GET"/u);
assert.doesNotMatch(
  read("scripts/release/release-completion-github.mjs"),
  /"--method", "(?:POST|PATCH|PUT|DELETE)"/u,
);
assert.match(managerScript, /--recovery-release-sha/u);
assert.match(read("scripts/lib/release-approval.mjs"), /Publish Release · recovery/u);
assert.match(read("scripts/release/release-approval-provenance.mjs"), /verify-prepublication-release-recovery\.mjs/u);
for (const command of [
  "status",
  "setup-check",
  "impact",
  "release-pr",
  "publish-plan",
  "publish",
  "approve",
  "post-release",
  "openai-handoff",
]) {
  assert.match(managerScript, new RegExp(`(?:case |")${command}`, "u"));
}
assert.doesNotMatch(managerScript, /commandResult\("git"|\["release", "create"\]/u);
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

console.log("Release Please, release-impact, workflow, and management fixtures passed.");
