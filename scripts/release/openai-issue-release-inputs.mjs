import path from "node:path";
import valid from "semver/functions/valid.js";
import { validateReleaseSubjectDocument } from "../lib/release-subject-validation.mjs";
import { RELEASE_SUBJECT_SCHEMA_PATH } from "../lib/release-subject-files.mjs";
import { githubHandoffRequest } from "../lib/openai-handoff-source.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const { bytes: ghBytes } = githubHandoffRequest;
export const ghJson = githubHandoffRequest.json;

export const subjectFromRelease = function subjectFromRelease(repository, release, releaseAsset) {
  const asset = releaseAsset(release, "release-subject.json");

  try {
    return JSON.parse(
      ghBytes([
        "-H",
        "Accept: application/octet-stream",
        `repos/${repository}/releases/assets/${asset.id}`,
      ]).toString("utf-8"),
    );
  } catch (error) {
    throw new Error(
      `Could not read release-subject.json for ${release.tag_name}: ${error.message}`,
      { cause: error },
    );
  }
};

export const releaseAsset = function releaseAsset(release, name) {
  const matches = Array.isArray(release?.assets)
    ? release.assets.filter((asset) => asset?.name === name)
    : [];

  if (matches.length !== 1) {
    throw new Error(`Release ${release?.tag_name ?? "(unknown)"} must contain exactly one ${name}`);
  }

  return matches[0];
};

export const validateCurrentSubject = function validateCurrentSubject(subject, options) {
  const errors = validateReleaseSubjectDocument(subject, {
    schemaPath: path.join(repositoryRoot, RELEASE_SUBJECT_SCHEMA_PATH),
    expected: {
      sourceRevision: options.releaseSha,
      sourceState: "clean",
      releaseVersion: options.releaseVersion,
      status: "pass",
    },
    validateSubjectFiles: false,
  });

  if (errors.length > 0) {
    throw new Error(`Release subject is invalid: ${errors.join("; ")}`);
  }

  if (!valid(subject.pluginVersion)) {
    throw new Error("Release subject pluginVersion is invalid");
  }

  return subject;
};
