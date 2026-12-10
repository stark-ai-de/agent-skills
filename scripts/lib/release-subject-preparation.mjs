import { isSha256 } from "./release-subject-files.mjs";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { normalizeReleaseSubject } from "./release-subject.mjs";

// Seed path only. This file is captured without release-descriptor.mjs.
const PLUGIN_SOURCE_PATH = "plugins/stark-ai-developer.source.json";
const PACKAGE_JSON_PATH = "package.json";

export const readJson = function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
};

export const normalizeReport = function normalizeReport(report) {
  try {
    return normalizeReleaseSubject(report, { releaseTag: process.env.RELEASE_TAG });
  } catch {
    return null;
  }
};

const hasSubjectDigests = (normalized) =>
  isSha256(normalized.subjects.openai.sha256) &&
  (normalized.schemaVersion < 2 || isSha256(normalized.subjects.openaiSkillsOnly?.sha256)) &&
  isSha256(normalized.subjects.portable.sha256);

export const hasCurrentReport = function hasCurrentReport(report) {
  const normalized = normalizeReport(report);

  if (!normalized) {
    return false;
  }

  const historical = normalized.sourceRevision.tag === "v0.19.1";

  const allowedStatus =
    normalized.status === "blocked" ||
    normalized.status === (historical ? "not_applicable" : "pass");

  return Boolean(
    allowedStatus &&
    (!historical || normalized.releaseVersion === "0.19.1") &&
    hasSubjectDigests(normalized),
  );
};

const legacyReleaseTag = (evidence) => {
  const validatedReleaseTag = process.env.RELEASE_TAG;
  const evidenceReleaseTag = evidence.releaseTag;

  if (validatedReleaseTag && evidenceReleaseTag && evidenceReleaseTag !== validatedReleaseTag) {
    throw new Error(
      `legacy evidence release tag ${evidenceReleaseTag} does not match ${validatedReleaseTag}`,
    );
  }

  return validatedReleaseTag ?? evidenceReleaseTag;
};

const legacyReleaseIdentity = function legacyReleaseIdentity(evidence) {
  const releaseTag = legacyReleaseTag(evidence);
  const tagMatch = /^v(?<version>[0-9]+\.[0-9]+\.[0-9]+(?:[-+][0-9A-Za-z.-]+)?)$/u.exec(releaseTag);

  if (!tagMatch) {
    throw new Error("legacy release evidence requires a validated release tag");
  }

  const [, tagVersion] = tagMatch;
  const packageVersion = readJson(path.join(process.cwd(), PACKAGE_JSON_PATH))?.version;

  if (packageVersion && packageVersion !== tagVersion) {
    throw new Error(`tag-local package version ${packageVersion} does not match ${releaseTag}`);
  }

  if (evidence.releaseVersion && evidence.releaseVersion !== tagVersion) {
    throw new Error(
      `legacy evidence release version ${evidence.releaseVersion} does not match ${releaseTag}`,
    );
  }

  return { releaseTag, releaseVersion: packageVersion ?? tagVersion };
};

const legacyReportDetails = (evidence) => {
  const pluginSourcePath = path.join(process.cwd(), PLUGIN_SOURCE_PATH);
  const pluginSource = readJson(pluginSourcePath) ?? {};
  const pluginVersion = evidence.package?.version ?? pluginSource.version ?? "unknown";
  const reproducibility = evidence.reproducibility ?? {};

  return {
    pluginVersion,
    archiveProfile: reproducibility.archiveProfile ?? "zip-store-v1",
    differences: reproducibility.differences ?? [],
  };
};

export const legacyReport = function legacyReport(evidence) {
  const archives = new Object(evidence?.archives);
  const openai = archives["openai.zip"];
  const portable = archives["portable.zip"];

  if (![openai, portable].every(Boolean)) {
    return null;
  }

  const { releaseTag, releaseVersion } = legacyReleaseIdentity(evidence);

  const matchingStatus = releaseTag === "v0.19.1" ? "not_applicable" : "pass";

  return {
    status: evidence.reproducibility?.byteIdentical === true ? matchingStatus : "blocked",
    ...legacyReportDetails(evidence),
    sourceRevision: {
      commit: process.env.RELEASE_SHA ?? evidence.sourceCommit,
      tag: releaseTag,
      state: evidence.sourceState ?? "unknown",
    },
    releaseVersion,
    openai: { sha256: openai.sha256, bytes: openai.bytes },
    portable: { sha256: portable.sha256, bytes: portable.bytes },
  };
};
