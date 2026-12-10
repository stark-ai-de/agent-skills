import { checkFiles } from "./release-subject-archives.mjs";
import { formatAjvErrors } from "./ajv-errors.mjs";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

import Ajv2020 from "ajv/dist/2020.js";

import { RELEASE_SUBJECT_SCHEMA_PATH, readReleaseSubject } from "./release-subject-files.mjs";
import { isMultiProfileReleaseTag } from "./release-assets.mjs";

const isObject = new Ajv2020().compile({ type: "object" });

const readSchema = function readSchema(schemaPath) {
  return JSON.parse(fs.readFileSync(schemaPath, "utf-8"));
};

const validateExpected = function validateExpected(document, expectedValues) {
  const errors = [];

  const expected = expectedValues ?? {};

  const checks = [
    [
      expected.sourceRevision,
      document.sourceRevision.commit,
      `sourceRevision.commit must equal expected source revision ${expected.sourceRevision}`,
    ],
    [
      expected.sourceTag,
      document.sourceRevision.tag,
      `sourceRevision.tag must equal expected source tag ${expected.sourceTag}`,
    ],
    [
      expected.sourceState,
      document.sourceRevision.state,
      `sourceRevision.state must equal expected source state ${expected.sourceState}`,
    ],
    [
      expected.releaseVersion,
      document.releaseVersion,
      `releaseVersion must equal expected release version ${expected.releaseVersion}`,
    ],
    [
      expected.pluginVersion,
      document.pluginVersion,
      `pluginVersion must equal expected plugin version ${expected.pluginVersion}`,
    ],
    [
      expected.archiveProfile,
      document.archiveProfile,
      `archiveProfile must equal expected archive profile ${expected.archiveProfile}`,
    ],
    [expected.status, document.status, `status must equal expected status ${expected.status}`],
  ];

  for (const [wanted, actual, message] of checks) {
    if (wanted && wanted !== actual) {
      errors.push(message);
    }
  }

  if (document.status === "pass" && document.differences.length > 0) {
    errors.push("pass release subjects must not contain differences");
  }

  return errors;
};

const checkReleaseTag = (document, errors) => {
  if (
    isMultiProfileReleaseTag(`v${document.releaseVersion}`) &&
    ![2, 3].includes(document.schemaVersion)
  ) {
    errors.push("multi-profile release tags require a multi-profile release subject schema");
  }

  if (!/^v\d+\.\d+\.\d+$/u.test(document.sourceRevision.tag)) {
    return;
  }

  if (document.sourceRevision.tag !== `v${document.releaseVersion}`) {
    errors.push("source tag must match releaseVersion");
  }

  if (!isMultiProfileReleaseTag(document.sourceRevision.tag) && document.schemaVersion !== 1) {
    errors.push("historical release tags require their legacy release subject schema");
  }
};

const checkProfiles = (document, errors) => {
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
};

const checkInvariants = (document, { expected, subjectDirectory, validateSubjectFiles }) => {
  const errors = validateExpected(document, expected);

  checkReleaseTag(document, errors);

  if (document.schemaVersion >= 2) {
    checkProfiles(document, errors);
  }

  checkOptionalMembership(document, errors);

  if (subjectDirectory && validateSubjectFiles) {
    checkFiles(document, subjectDirectory, errors);
  }

  return errors;
};

export const validateReleaseSubjectDocument = function validateReleaseSubjectDocument(
  document,
  { schemaPath, subjectDirectory, expected, validateSubjectFiles = true } = {},
) {
  if (!isObject(document)) {
    return ["release subject must be a JSON object"];
  }

  if (!schemaPath) {
    throw new Error("schemaPath is required to validate a release subject");
  }

  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(readSchema(schemaPath));

  if (!validate(document)) {
    return formatAjvErrors(validate.errors);
  }

  return checkInvariants(document, { expected, subjectDirectory, validateSubjectFiles });
};

export const validateReleaseSubjectFile = function validateReleaseSubjectFile(
  filePath,
  options = {},
) {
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
};

export const releaseSubjectSchemaPath = fileURLToPath(
  new URL(`../../${RELEASE_SUBJECT_SCHEMA_PATH}`, import.meta.url),
);

const checkOptionalMembership = (document, errors) => {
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
};
