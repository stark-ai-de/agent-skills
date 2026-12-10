import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import Ajv2020 from "ajv/dist/2020.js";
import { unzipSync } from "fflate";

import { RELEASE_SUBJECT_SCHEMA_PATH, readReleaseSubject, sha256File } from "./release-subject.mjs";
import { isMultiProfileReleaseTag } from "./release-assets.mjs";

export const releaseSubjectSchemaPath = fileURLToPath(
  new URL(`../../${RELEASE_SUBJECT_SCHEMA_PATH}`, import.meta.url),
);

function formatAjvErrors(errors = []) {
  return errors.map((error) => `${error.instancePath || "/"} ${error.message}`);
}

function readSchema(schemaPath) {
  return JSON.parse(fs.readFileSync(schemaPath, "utf-8"));
}

function validateExpected(document, expected) {
  const errors = [];

  if (!expected) {
    return errors;
  }
  if (expected.sourceRevision && document.sourceRevision.commit !== expected.sourceRevision) {
    errors.push(
      `sourceRevision.commit must equal expected source revision ${expected.sourceRevision}`,
    );
  }

  if (expected.sourceTag && document.sourceRevision.tag !== expected.sourceTag) {
    errors.push(`sourceRevision.tag must equal expected source tag ${expected.sourceTag}`);
  }

  if (expected.sourceState && document.sourceRevision.state !== expected.sourceState) {
    errors.push(`sourceRevision.state must equal expected source state ${expected.sourceState}`);
  }

  if (expected.releaseVersion && document.releaseVersion !== expected.releaseVersion) {
    errors.push(`releaseVersion must equal expected release version ${expected.releaseVersion}`);
  }

  if (expected.pluginVersion && document.pluginVersion !== expected.pluginVersion) {
    errors.push(`pluginVersion must equal expected plugin version ${expected.pluginVersion}`);
  }

  if (expected.archiveProfile && document.archiveProfile !== expected.archiveProfile) {
    errors.push(`archiveProfile must equal expected archive profile ${expected.archiveProfile}`);
  }

  if (expected.status && document.status !== expected.status) {
    errors.push(`status must equal expected status ${expected.status}`);
  }

  return errors;
}

const validatePluginIdentity = (archivePath, plugin) => {
  if (!plugin) {
    return [];
  }
  try {
    const files = unzipSync(fs.readFileSync(archivePath));
    const manifest = JSON.parse(Buffer.from(files[".codex-plugin/plugin.json"]));
    const entries = JSON.parse(Buffer.from(files[".mcp.json"]));
    const servers = Object.values(entries.mcpServers);

    if (
      manifest.name === plugin.pluginId &&
      manifest.version === plugin.version &&
      servers.length === 1 &&
      servers[0].url === plugin.endpoint
    ) {
      return [];
    }
  } catch {
    return [`${path.basename(archivePath)} has invalid OpenAI package metadata`];
  }

  return [`${path.basename(archivePath)} does not match the declared plugin identity`];
};

const validateArchiveFiles = (document, subjectDirectory) => {
  const errors = [];
  const directory = path.resolve(subjectDirectory);

  for (const legacyName of ["SHA256SUMS", "IDENTITY"]) {
    if (fs.existsSync(path.join(directory, legacyName))) {
      errors.push(`${legacyName} is not part of the release subject contract`);
    }
  }

  for (const key of Object.keys(document.subjects)) {
    const subject = document.subjects[key];
    const archivePath = path.join(directory, subject.name);

    if (!fs.statSync(archivePath, { throwIfNoEntry: false })) {
      errors.push(`subjects.${key}.name archive is missing: ${subject.name}`);
      continue;
    }

    const stat = fs.statSync(archivePath);
    const digest = sha256File(archivePath);

    if (stat.size !== subject.bytes) {
      errors.push(`subjects.${key}.bytes does not match ${subject.name}`);
    }

    if (digest !== subject.sha256) {
      errors.push(`subjects.${key}.sha256 does not match ${subject.name}`);
    }

    errors.push(...validatePluginIdentity(archivePath, document.optionalPlugins?.[key]));
  }
  return errors;
};

export function validateReleaseSubjectDocument(
  document,
  { schemaPath, subjectDirectory, expected, validateSubjectFiles = true } = {},
) {
  const errors = [];

  if (!document || typeof document !== "object" || Array.isArray(document)) {
    return ["release subject must be a JSON object"];
  }

  if (!schemaPath) {
    throw new Error("schemaPath is required to validate a release subject");
  }

  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(readSchema(schemaPath));

  if (!validate(document)) {
    errors.push(...formatAjvErrors(validate.errors));
  }
  if (errors.length > 0) {
    return errors;
  }

  errors.push(...validateExpected(document, expected));

  if (document.status === "pass" && document.differences.length > 0) {
    errors.push("pass release subjects must not contain differences");
  }

  if (
    isMultiProfileReleaseTag(`v${document.releaseVersion}`) &&
    ![2, 3].includes(document.schemaVersion)
  ) {
    errors.push("multi-profile release tags require a multi-profile release subject schema");
  }

  if (/^v\d+\.\d+\.\d+$/.test(document.sourceRevision.tag)) {
    if (document.sourceRevision.tag !== `v${document.releaseVersion}`) {
      errors.push("source tag must match releaseVersion");
    }

    if (!isMultiProfileReleaseTag(document.sourceRevision.tag) && document.schemaVersion !== 1) {
      errors.push("historical release tags require their legacy release subject schema");
    }
  }

  if (document.schemaVersion >= 2) {
    for (const profile of [document.openaiProfile, document.openaiSkillsOnlyProfile]) {
      if (profile.archive !== `dist/openai/${profile.pluginId}-${profile.version}.zip`) {
        errors.push(`${profile.profile} archive must match its plugin identity and version`);
      }
    }

    if (document.openaiSkillsOnlyProfile.version !== document.pluginVersion) {
      errors.push("skills-only profile version must equal the bundled plugin version");
    }

    if (document.subjects.openai.sha256 === document.subjects.openaiSkillsOnly.sha256) {
      errors.push("OpenAI profiles must have distinct archive digests");
    }

    if (document.openaiProfile.listingUrl === document.openaiSkillsOnlyProfile.listingUrl) {
      errors.push("OpenAI profile portal targets must be distinct");
    }
  }

  for (const key of Object.keys(document.subjects).filter(
    (name) => !["openai", "openaiSkillsOnly", "portable"].includes(name),
  )) {
    if (!document.optionalPlugins?.[key] || document.subjects[key].name !== `${key}-plugin.zip`) {
      errors.push(`Optional plugin and archive membership must match for ${key}`);
    }
  }

  for (const key of Object.keys(document.optionalPlugins ?? {})) {
    if (!Object.hasOwn(document.subjects, key)) {
      errors.push(`Optional plugin and archive membership must match for ${key}`);
    }
  }

  if (subjectDirectory && validateSubjectFiles) {
    errors.push(...validateArchiveFiles(document, subjectDirectory));
  }

  return errors;
}

export function validateReleaseSubjectFile(filePath, options = {}) {
  const absoluteFile = path.resolve(filePath);

  try {
    const document = readReleaseSubject(absoluteFile);

    const schemaPath =
      options.schemaPath ??
      path.resolve(path.dirname(absoluteFile), "../", RELEASE_SUBJECT_SCHEMA_PATH);

    return {
      document,
      errors: validateReleaseSubjectDocument(document, {
        ...options,
        schemaPath,
        subjectDirectory:
          options.validateSubjectFiles === false
            ? undefined
            : (options.subjectDirectory ?? path.dirname(absoluteFile)),
      }),
    };
  } catch (error) {
    return { document: null, errors: [error.message] };
  }
}
