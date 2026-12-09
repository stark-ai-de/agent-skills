import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import { RELEASE_SUBJECT_FILE } from "../lib/release-subject.mjs";
import { validateReleaseSubjectFile } from "../lib/release-subject-validation.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const schemaPath = path.join(
  repositoryRoot,
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
);

export const digestBuffer = function digestBuffer(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
};

const normalizedReleaseBody = function normalizedReleaseBody(value) {
  return (Object(value) !== value && String(value) === value ? value : "")
    .replaceAll(/\r\n?/gu, "\n")
    .replace(/\n+$/u, "");
};

export const releaseBodySha256 = function releaseBodySha256(value) {
  return digestBuffer(Buffer.from(normalizedReleaseBody(value), "utf-8"));
};

export const readLocalSubjects = function readLocalSubjects(options) {
  if (!fs.existsSync(options.notesFile) || !fs.statSync(options.notesFile).isFile()) {
    throw new Error(`Release notes file is missing: ${options.notesFile}`);
  }

  const releaseBody = fs.readFileSync(options.notesFile, "utf-8");
  const subjectFile = path.join(options.subjectsDir, RELEASE_SUBJECT_FILE);

  const validation = validateReleaseSubjectFile(subjectFile, {
    schemaPath,
    subjectDirectory: options.subjectsDir,
    expected: {
      sourceRevision: options.releaseSha,
      sourceState: "clean",
      releaseVersion: options.releaseVersion,
      status: "pass",
    },
  });

  if (validation.errors.length > 0) {
    throw new Error(`Local release subjects are invalid: ${validation.errors.join("; ")}`);
  }

  const expectedSubjects = {};
  const subjectPaths = {};

  for (const subject of Object.values(validation.document.subjects)) {
    expectedSubjects[subject.name] = { sha256: subject.sha256, bytes: subject.bytes };
    subjectPaths[subject.name] = path.join(options.subjectsDir, subject.name);
  }

  const subjectBytes = fs.readFileSync(subjectFile);
  expectedSubjects[RELEASE_SUBJECT_FILE] = {
    sha256: digestBuffer(subjectBytes),
    bytes: subjectBytes.length,
  };
  subjectPaths[RELEASE_SUBJECT_FILE] = subjectFile;
  const required = releaseAssetNamesForTag(options.tag).toSorted();

  if (JSON.stringify(Object.keys(subjectPaths).toSorted()) !== JSON.stringify(required)) {
    throw new Error("Release subject assets do not match the tag's required asset set");
  }

  return {
    expectedSubjects,
    subjectPaths,
    expectedRelease: {
      title: options.tag,
      body: releaseBody,
      bodySha256: releaseBodySha256(releaseBody),
      prerelease: false,
    },
  };
};
