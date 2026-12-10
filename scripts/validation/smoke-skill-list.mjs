import { stripVTControlCharacters } from "node:util";

const SKILL_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

const canonicalSkillNames = function canonicalSkillNames(names, label) {
  if (!Array.isArray(names)) {
    throw new TypeError(`${label} skill names must be an array.`);
  }

  const normalized = names.map((name) => {
    if (
      Object.getPrototypeOf(name ?? false) !== String.prototype ||
      name !== String(name) ||
      !SKILL_NAME_PATTERN.test(name)
    ) {
      throw new Error(`${label} contains an invalid skill name: ${JSON.stringify(name)}.`);
    }

    return name;
  });

  const duplicates = normalized.filter((name, index) => normalized.indexOf(name) !== index);

  if (duplicates.length > 0) {
    throw new Error(
      `${label} contains duplicate skill name(s): ${[...new Set(duplicates)].join(", ")}.`,
    );
  }

  return normalized.toSorted();
};

const assertReportedCount = function assertReportedCount(plainOutput, listedCount) {
  const reportedCountMatches = [...plainOutput.matchAll(/\bFound\s+(?<count>\d+)\s+skills?\b/giu)];

  if (reportedCountMatches.length !== 1) {
    throw new Error("Smoke install CLI output must report exactly one discovered-skill count.");
  }

  const reportedCount = Number(reportedCountMatches[0].groups.count);

  if (reportedCount !== listedCount) {
    throw new Error(
      `Smoke install CLI reported ${reportedCount} skill(s) but listed ${listedCount}.`,
    );
  }
};

const parseSkillsListOutput = function parseSkillsListOutput(output) {
  const plainOutput = stripVTControlCharacters(String(output)).replaceAll("\r", "");
  const lines = plainOutput.split("\n");
  const sectionStart = lines.findIndex((line) => /\bAvailable Skills\s*$/u.test(line));

  if (sectionStart === -1) {
    if (/no skills found/iu.test(plainOutput)) {
      return [];
    }

    throw new Error("Smoke install CLI output did not contain an Available Skills section.");
  }

  const listedNames = [];

  for (const line of lines.slice(sectionStart + 1)) {
    if (/\bUse --skill\b/u.test(line)) {
      break;
    }

    const match = line.match(/^\s*(?:│|\|) {4}(?<name>[a-z0-9]+(?:-[a-z0-9]+)*)\s*$/u);

    if (match) {
      listedNames.push(match.groups.name);
    }
  }

  const names = canonicalSkillNames(listedNames, "CLI list output");
  assertReportedCount(plainOutput, names.length);

  return names;
};

export const assertExactPublicSkillSet = function assertExactPublicSkillSet(expectedNames, output) {
  const expected = canonicalSkillNames(expectedNames, "Expected public catalog");
  const actual = parseSkillsListOutput(output);
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  const missing = expected.filter((name) => !actualSet.has(name));
  const unexpected = actual.filter((name) => !expectedSet.has(name));

  if (missing.length > 0 || unexpected.length > 0) {
    throw new Error(
      `Smoke install CLI skill set mismatch; missing ${missing.join(", ") || "none"}; unexpected ${unexpected.join(", ") || "none"}.`,
    );
  }

  return actual;
};
