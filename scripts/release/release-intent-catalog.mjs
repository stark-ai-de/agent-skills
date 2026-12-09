import { isDeepStrictEqual } from "node:util";

import {
  automatedReleaseVersionSupported,
  FIRST_AUTOMATED_RELEASE_VERSION,
} from "../lib/release-please-version.mjs";
import { GENERATED_RELEASE_FILES } from "../lib/release-please.mjs";

import { readGitFile, readTargetFile } from "./release-intent-input.mjs";
import {
  isVersionIncrease,
  jsonDocument,
  releaseDocumentVersion,
} from "./release-intent-versions.mjs";

import { checkGeneratedChangelog, readChangelog } from "./release-intent-changelog.mjs";

const jsonDiffChangesOnlyKey = (baseText, currentText, key) => {
  const base = jsonDocument(baseText);
  const current = jsonDocument(currentText);

  if (!base || !current || !Object.hasOwn(base, key) || !Object.hasOwn(current, key)) {
    return false;
  }

  current[key] = base[key];

  return isDeepStrictEqual(current, base);
};

const readVersions = (args, errors) => {
  const basePackageText = readGitFile(args.baseRef, "package.json");
  const currentPackageText = readTargetFile("package.json", args.headRef);
  const baseManifestText = readGitFile(args.baseRef, ".release-please-manifest.json");
  const currentManifestText = readTargetFile(".release-please-manifest.json", args.headRef);
  const basePackageVersion = releaseDocumentVersion(basePackageText, "version");
  const currentPackageVersion = releaseDocumentVersion(currentPackageText, "version");
  const baseManifestVersion = releaseDocumentVersion(baseManifestText, ".");
  const currentManifestVersion = releaseDocumentVersion(currentManifestText, ".");
  const packageChanged = basePackageVersion !== currentPackageVersion;

  const manifestChanged =
    baseManifestVersion !== null && baseManifestVersion !== currentManifestVersion;

  if (baseManifestVersion === null) {
    const currentManifest = jsonDocument(currentManifestText);

    if (
      currentManifestVersion !== basePackageVersion ||
      !currentManifest ||
      JSON.stringify(Object.keys(currentManifest).toSorted()) !== JSON.stringify(["."])
    ) {
      errors.push(
        "The initial Release Please manifest must contain only the existing package.json baseline",
      );
    }
  }

  return {
    basePackageText,
    currentPackageText,
    baseManifestText,
    currentManifestText,
    basePackageVersion,
    currentPackageVersion,
    baseManifestVersion,
    currentManifestVersion,
    packageChanged,
    manifestChanged,
  };
};

const checkManifestVersions = (metadata, errors) => {
  const { baseManifestVersion, basePackageVersion, currentManifestVersion, currentPackageVersion } =
    metadata;

  if (baseManifestVersion !== basePackageVersion) {
    errors.push("The base Release Please manifest and package.json versions must match");
  }

  if (currentManifestVersion !== currentPackageVersion) {
    errors.push("The generated Release Please manifest and package.json versions must match");
  }
};

const checkVersions = (metadata, addedVersions, errors) => {
  const { basePackageVersion, currentPackageVersion, packageChanged, manifestChanged } = metadata;

  if (![packageChanged, manifestChanged, addedVersions.length === 1].every(Boolean)) {
    errors.push(
      "Generated release PRs must update package.json, .release-please-manifest.json, and exactly one CHANGELOG.md release section together",
    );
  }

  const versionLabel = currentPackageVersion ?? "(missing)";

  if (!isVersionIncrease(basePackageVersion, currentPackageVersion)) {
    errors.push(
      `package.json version must increase from ${basePackageVersion ?? "(missing)"}; got ${versionLabel}`,
    );
  }

  if (!automatedReleaseVersionSupported(currentPackageVersion)) {
    errors.push(
      `Generated release versions must be ${FIRST_AUTOMATED_RELEASE_VERSION} or newer; got ${versionLabel}`,
    );
  }

  if (
    basePackageVersion === "0.20.1" &&
    currentPackageVersion !== FIRST_AUTOMATED_RELEASE_VERSION
  ) {
    errors.push(
      `The first generated release after 0.20.1 must be ${FIRST_AUTOMATED_RELEASE_VERSION}; got ${versionLabel}`,
    );
  }

  checkManifestVersions(metadata, errors);
};

const checkGeneratedFiles = (metadata, errors) => {
  const { basePackageText, currentPackageText, baseManifestText, currentManifestText } = metadata;

  if (!jsonDiffChangesOnlyKey(basePackageText, currentPackageText, "version")) {
    errors.push("Generated release PRs may change only package.json version");
  }

  if (!jsonDiffChangesOnlyKey(baseManifestText, currentManifestText, ".")) {
    errors.push("Generated release PRs may change only the root manifest version");
  }
};

const checkFeatureFiles = (files, baseManifestVersion, errors) => {
  if (baseManifestVersion !== null && files.includes(".release-please-manifest.json")) {
    errors.push("Feature PRs must not change .release-please-manifest.json");
  }

  if (files.includes("CHANGELOG.md")) {
    errors.push("Feature PRs must not change the root CHANGELOG.md");
  }
};

export const checkCatalogRelease = (files, args, { errors, reasons }) => {
  const metadata = readVersions(args, errors);
  const changelog = readChangelog(args, errors);
  const { addedVersions } = changelog;
  const { packageChanged, manifestChanged, baseManifestVersion, currentPackageVersion } = metadata;

  if (packageChanged || manifestChanged || addedVersions.length > 0) {
    checkVersions(metadata, addedVersions, errors);
    checkGeneratedFiles(metadata, errors);
    checkGeneratedChangelog(changelog, currentPackageVersion, errors);

    if (JSON.stringify(files) !== JSON.stringify([...GENERATED_RELEASE_FILES])) {
      errors.push(
        `Generated release PRs may change only ${GENERATED_RELEASE_FILES.join(", ")}; got ${files.join(", ")}`,
      );
    }

    reasons.push(`generated catalog release ${currentPackageVersion ?? "(missing)"}`);

    return { contractKind: "release-pr", releaseVersion: currentPackageVersion ?? "" };
  }

  checkFeatureFiles(files, baseManifestVersion, errors);

  return { contractKind: "none", releaseVersion: "" };
};
