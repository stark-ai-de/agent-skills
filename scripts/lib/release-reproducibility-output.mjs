import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { RELEASE_SUBJECT_FILE } from "./release-subject.mjs";
import { assertReleaseSubjectRevision } from "./release-subject-files.mjs";
import { validateReleaseSubjectDocument } from "./release-subject-validation.mjs";

export const writeReleaseSubjects = function writeReleaseSubjects(directory, firstBuild) {
  fs.mkdirSync(directory, { recursive: true, mode: 0o755 });

  for (const legacyName of ["SHA256SUMS", "IDENTITY"]) {
    fs.rmSync(path.join(directory, legacyName), { force: true });
  }

  for (const name of ["openai-skills-only.zip", "openai-tools.zip", "portable.zip"]) {
    fs.copyFileSync(firstBuild.archives[name].output, path.join(directory, name));
  }
};

export const writeReleaseSubjectMetadata = function writeReleaseSubjectMetadata(
  directory,
  report,
  repositoryRoot,
) {
  assertReleaseSubjectRevision(report.sourceRevision.commit);

  const schemaPath = path.join(
    repositoryRoot,
    "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
  );

  const errors = validateReleaseSubjectDocument(report, {
    schemaPath,
    subjectDirectory: directory,
  });

  if (errors.length > 0) {
    throw new Error(`release-subject.json is invalid:\n${errors.join("\n")}`);
  }

  const filePath = path.join(directory, RELEASE_SUBJECT_FILE);
  const temporary = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`, { mode: 0o644 });
  fs.renameSync(temporary, filePath);
};

export const writeSubjectOutputs = function writeSubjectOutputs(filePath, report, openaiArchive) {
  if (!filePath) {
    return;
  }

  const lines = [
    `status=${report.status}`,
    `source_sha=${report.sourceRevision.commit}`,
    `release_version=${report.releaseVersion}`,
    `plugin_version=${report.pluginVersion}`,
    `openai_sha=${report.subjects.openai.sha256}`,
    `skills_only_sha=${report.subjects.openaiSkillsOnly.sha256}`,
    `portable_sha=${report.subjects.portable.sha256}`,
    `openai_bytes=${report.subjects.openai.bytes}`,
    `skills_only_bytes=${report.subjects.openaiSkillsOnly.bytes}`,
    `portable_bytes=${report.subjects.portable.bytes}`,
    `archive_profile=${report.archiveProfile}`,
    `openai_archive=${openaiArchive}`,
  ];

  fs.appendFileSync(filePath, `${lines.join("\n")}\n`);
};

export const writeSubjectReport = function writeSubjectReport(filePath, report) {
  if (!filePath) {
    return;
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o755 });
  fs.writeFileSync(filePath, `${JSON.stringify(report, null, 2)}\n`);
};
