import { checkDirectorySkills, checkSkillsOnly } from "./openai-directory-skill-comparison.mjs";

const PLUGIN_FIELDS = [
  "name",
  "version",
  "displayName",
  "developerName",
  "category",
  "capabilities",
  "starterPrompts",
  "websiteURL",
  "privacyPolicyURL",
  "termsOfServiceURL",
  "brandColor",
];

const formatValue = function formatValue(value) {
  return JSON.stringify(value);
};

export const compareDirectoryIdentity = function compareDirectoryIdentity({
  expectedPluginId,
  expectedIdentity,
  directoryIdentity,
}) {
  const errors = [];

  if (directoryIdentity.id !== expectedPluginId) {
    errors.push(
      `[DIR-001] directory id ${formatValue(directoryIdentity.id)} does not match listing plugin id ${formatValue(expectedPluginId)}`,
    );
  }

  if (directoryIdentity.status !== "ENABLED") {
    errors.push(
      `[DIR-001] directory status is ${formatValue(directoryIdentity.status)}, expected ENABLED`,
    );
  }

  for (const field of PLUGIN_FIELDS) {
    if (formatValue(expectedIdentity[field]) !== formatValue(directoryIdentity[field])) {
      errors.push(
        `[DIR-001] ${field} mismatch: repository ${formatValue(expectedIdentity[field])} vs directory ${formatValue(directoryIdentity[field])}`,
      );
    }
  }

  checkDirectorySkills(
    expectedIdentity.skillRecords ?? [],
    directoryIdentity.skillRecords ?? [],
    errors,
  );
  checkSkillsOnly(directoryIdentity.skillsOnly, errors);

  return errors;
};
