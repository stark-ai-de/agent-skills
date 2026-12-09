import path from "node:path";

import { bullets, section } from "./readiness-eval-markdown.mjs";

export const isPrimitiveString = (value) => {
  const boxed = new Object(value);

  return value !== boxed && value === String(value);
};

const hasControlCharacter = (value) => {
  for (const character of value) {
    const codePoint = character.codePointAt(0);

    if (codePoint < 32 || codePoint === 127) {
      return true;
    }
  }

  return false;
};

export const disallowedPath = (value) =>
  value.includes("\\") ||
  value.includes("|") ||
  hasControlCharacter(value) ||
  /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value) ||
  path.posix.isAbsolute(value);

export const canonicalFixturePath = (value) => {
  if (!isPrimitiveString(value) || !value || value !== value.trim() || disallowedPath(value)) {
    return null;
  }

  const normalized = path.posix.normalize(value);

  return normalized === "." || normalized === ".." || normalized.startsWith("../")
    ? null
    : normalized;
};

const sortedUniquePaths = (fixtures) => [...new Set(fixtures)].toSorted();

export const canonicalFixturePaths = (text) => {
  const fixtures = [...bullets(section(text, "Fixture")), ...bullets(section(text, "Fixtures"))];
  const canonical = fixtures.map(canonicalFixturePath);

  return canonical.every(Boolean) ? sortedUniquePaths(canonical) : null;
};

const validFixtureFamily = (value) => {
  const fixtures = value.slice("fixture:".length).split("|");
  const canonical = fixtures.map(canonicalFixturePath);

  return canonical.every(Boolean) && fixtures.join("|") === sortedUniquePaths(canonical).join("|");
};

export const validSplitFamily = (value) => {
  if (!isPrimitiveString(value) || value !== value.trim()) {
    return false;
  }

  if (/^[a-z0-9][a-z0-9-]{0,79}$/u.test(value) || /^case:[a-z0-9][a-z0-9-]{0,127}$/u.test(value)) {
    return true;
  }

  return value.startsWith("fixture:") && validFixtureFamily(value);
};

export const isManifestRecord = (value) =>
  value !== null &&
  Object(value) === value &&
  !Array.isArray(value) &&
  !Object.prototype.isPrototypeOf.call(Function.prototype, value);
