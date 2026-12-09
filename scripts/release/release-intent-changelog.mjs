import {
  changelogReleaseOrder,
  changelogReleaseVersions,
  removeChangelogReleaseSection,
  splitChangelogSections,
} from "../lib/release-changelog.mjs";
import { readGitFile, readTargetFile } from "./release-intent-input.mjs";

export const readChangelog = (args, errors) => {
  const baseChangelog = readGitFile(args.baseRef, "CHANGELOG.md") ?? "";
  const currentChangelog = readTargetFile("CHANGELOG.md", args.headRef) ?? "";
  const baseSections = splitChangelogSections(baseChangelog);
  const currentSections = splitChangelogSections(currentChangelog);
  const baseVersions = changelogReleaseVersions(baseChangelog);
  const currentVersions = changelogReleaseVersions(currentChangelog);
  const addedVersions = [...currentVersions].filter((version) => !baseVersions.has(version));

  for (const version of baseVersions) {
    if (!currentSections.has(version)) {
      errors.push(`CHANGELOG.md removed historical release ${version}`);
    } else if (currentSections.get(version) !== baseSections.get(version)) {
      errors.push(`CHANGELOG.md rewrote historical release ${version}`);
    }
  }

  return { baseChangelog, currentChangelog, baseSections, currentSections, addedVersions };
};

export const checkGeneratedChangelog = (changelog, currentPackageVersion, errors) => {
  const { baseChangelog, currentChangelog, baseSections, currentSections, addedVersions } =
    changelog;

  if (addedVersions.length === 1 && addedVersions[0] !== currentPackageVersion) {
    errors.push(
      `CHANGELOG.md added ${addedVersions[0]}, but the generated package version is ${currentPackageVersion ?? "(missing)"}`,
    );
  }

  if (currentSections.get("Unreleased") !== baseSections.get("Unreleased")) {
    errors.push("Generated release PRs must preserve the existing Unreleased section");
  }

  if (changelogReleaseOrder(currentChangelog)[0] !== currentPackageVersion) {
    errors.push("The generated release must be the newest CHANGELOG.md release heading");
  }

  if (
    addedVersions.length !== 1 ||
    removeChangelogReleaseSection(currentChangelog, addedVersions[0]) !== baseChangelog
  ) {
    errors.push(
      "Generated release PRs may only insert one new CHANGELOG.md release section; all existing bytes must remain unchanged",
    );
  }
};
