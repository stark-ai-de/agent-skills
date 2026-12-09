import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";

export const RELEASE_SUBJECT_SCHEMA_PATH =
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json";

const readJson = function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (error) {
    throw new Error(`${filePath}: ${error.message}`, { cause: error });
  }
};

export const readReleaseSubject = function readReleaseSubject(filePath) {
  return readJson(filePath);
};

export const sha256File = function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
};

const GIT_COMMIT_HEX = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;

export const assertReleaseSubjectRevision = function assertReleaseSubjectRevision(sourceRevision) {
  if (!GIT_COMMIT_HEX.test(sourceRevision)) {
    throw new Error("release subjects require a committed source SHA");
  }
};

const checkArchive = (directory, key, subject, errors) => {
  const archivePath = path.join(directory, subject.name);

  if (!fs.existsSync(archivePath) || !fs.statSync(archivePath).isFile()) {
    errors.push(`subjects.${key}.name archive is missing: ${subject.name}`);

    return;
  }

  const stat = fs.statSync(archivePath);
  const digest = sha256File(archivePath);

  if (stat.size !== subject.bytes) {
    errors.push(`subjects.${key}.bytes does not match ${subject.name}`);
  }

  if (digest !== subject.sha256) {
    errors.push(`subjects.${key}.sha256 does not match ${subject.name}`);
  }
};

export const checkFiles = (document, subjectDirectory, errors) => {
  const directory = path.resolve(subjectDirectory);

  for (const legacyName of ["SHA256SUMS", "IDENTITY"]) {
    if (fs.existsSync(path.join(directory, legacyName))) {
      errors.push(`${legacyName} is not part of the release subject contract`);
    }
  }

  for (const key of document.schemaVersion === 2
    ? ["openai", "openaiSkillsOnly", "portable"]
    : ["openai", "portable"]) {
    checkArchive(directory, key, document.subjects[key], errors);
  }
};
