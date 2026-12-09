import assert from "node:assert/strict";
import {
  changelogReleaseOrder,
  changelogReleaseVersions,
  extractChangelogReleaseNotes,
  removeChangelogReleaseSection,
  splitChangelogSections,
} from "../lib/release-changelog.mjs";
import {
  automatedReleaseVersionSupported,
  FIRST_AUTOMATED_RELEASE_VERSION,
} from "../lib/release-please-version.mjs";

export const releaseChangelog = function releaseChangelog(
  version,
  { afterBaseline = false, preamble = "# Changelog" } = {},
) {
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
};

export const mixedChangelog = [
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
