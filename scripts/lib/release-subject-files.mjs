import { readJsonFile as readJson } from "./json-file.mjs";
import { isReleaseEvidenceString } from "./release-validation-runs.mjs";
import crypto from "node:crypto";
import fs from "node:fs";

export const RELEASE_SUBJECT_SCHEMA_PATH =
  "skill-evals/stark-ai-developer/evidence/release-subject.schema.json";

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

export const isSha256 = (value) => isReleaseEvidenceString(value) && /^[a-f0-9]{64}$/u.test(value);
