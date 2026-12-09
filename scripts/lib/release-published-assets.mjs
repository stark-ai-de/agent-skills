import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { releaseAssetNamesForTag } from "./release-assets.mjs";
import { RELEASE_SUBJECT_FILE } from "./release-subject.mjs";
import { sha256File } from "./release-subject-files.mjs";
import { validateReleaseSubjectFile } from "./release-subject-validation.mjs";

const isAssetList = new Ajv2020().compile({ type: "array", items: { type: "string" } });

const usableFile = function usableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);

    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
};

const publishedAssetNames = function publishedAssetNames(filePath) {
  if (!filePath || !usableFile(filePath)) {
    return null;
  }

  try {
    const names = JSON.parse(fs.readFileSync(filePath, "utf-8"));

    if (!isAssetList(names)) {
      return null;
    }

    return [...names].toSorted();
  } catch {
    return null;
  }
};

const semanticReleaseSubject = function semanticReleaseSubject(document) {
  return {
    schemaVersion: document.schemaVersion,
    status: document.status,
    sourceCommit: document.sourceRevision.commit,
    sourceState: document.sourceRevision.state,
    releaseVersion: document.releaseVersion,
    pluginVersion: document.pluginVersion,
    archiveProfile: document.archiveProfile,
    ...(document.schemaVersion === 2 && {
      openaiProfile: document.openaiProfile,
      openaiSkillsOnlyProfile: document.openaiSkillsOnlyProfile,
    }),
    subjects: {
      openai: document.subjects.openai,
      ...(document.schemaVersion === 2 && { openaiSkillsOnly: document.subjects.openaiSkillsOnly }),
      portable: document.subjects.portable,
    },
  };
};

const repositoryRoot = process.cwd();

const SUBJECT_KEYS = [
  ["openai", "published_openai_sha"],
  ["portable", "published_portable_sha"],
];

const MULTI_PROFILE_SUBJECT = ["openaiSkillsOnly", "published_skills_only_sha"];

const checkPublishedMetadata = (
  document,
  { publishedDir, releaseSha, releaseVersion },
  mismatches,
) => {
  const publishedSubjectPath = path.join(publishedDir, RELEASE_SUBJECT_FILE);

  if (usableFile(publishedSubjectPath)) {
    const publishedValidation = validateReleaseSubjectFile(publishedSubjectPath, {
      schemaPath: path.join(
        repositoryRoot,
        "skill-evals/stark-ai-developer/evidence/release-subject.schema.json",
      ),
      subjectDirectory: publishedDir,
      expected: {
        sourceRevision: releaseSha,
        sourceState: "clean",
        releaseVersion,
        status: "pass",
      },
    });

    if (publishedValidation.errors.length > 0) {
      mismatches.push(
        ...publishedValidation.errors.map((error) => `${RELEASE_SUBJECT_FILE}: ${error}`),
      );
    } else if (
      JSON.stringify(semanticReleaseSubject(publishedValidation.document)) !==
      JSON.stringify(semanticReleaseSubject(document))
    ) {
      mismatches.push(
        `${RELEASE_SUBJECT_FILE}: hosted metadata differs semantically from the tag-bound rebuild`,
      );
    }
  } else {
    mismatches.push(`${RELEASE_SUBJECT_FILE}: published metadata asset is missing`);
  }
};

const checkPublishedArchives = (document, publishedDir, output, mismatches) => {
  for (const [key, outputName] of document.schemaVersion === 2
    ? [...SUBJECT_KEYS, MULTI_PROFILE_SUBJECT]
    : SUBJECT_KEYS) {
    const subject = document.subjects[key];
    const publishedPath = path.join(publishedDir, subject.name);

    if (!usableFile(publishedPath)) {
      mismatches.push(`${subject.name}: published archive is missing`);
      continue;
    }

    const publishedHash = sha256File(publishedPath);
    output[outputName] = publishedHash;
    const publishedBytes = fs.statSync(publishedPath).size;

    if (publishedHash !== subject.sha256 || publishedBytes !== subject.bytes) {
      mismatches.push(
        `${subject.name}: published bytes or digest differs from release-subject.json`,
      );
    }
  }
};

export const comparePublished = (document, options, output) => {
  const { tag, assetNamesFile, publishedDir, currentThreeAsset } = options;
  const mismatches = [];
  const observedAssetNames = publishedAssetNames(assetNamesFile);
  const expectedAssetNames = releaseAssetNamesForTag(tag).toSorted();

  if (
    !observedAssetNames ||
    JSON.stringify(observedAssetNames) !== JSON.stringify(expectedAssetNames)
  ) {
    mismatches.push(
      `release assets: expected exactly ${expectedAssetNames.join(", ")}; got ${observedAssetNames?.join(", ") ?? "unavailable"}`,
    );
  }

  checkPublishedArchives(document, publishedDir, output, mismatches);

  if (currentThreeAsset) {
    checkPublishedMetadata(document, options, mismatches);
  }

  if (mismatches.length === 0) {
    output.status = "pass";
  } else {
    for (const mismatch of mismatches) {
      console.error(`- ${mismatch}`);
    }
  }
};
