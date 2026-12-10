import { compareSemver } from "../lib/release-profile-impact.mjs";

export const semverPattern = /^\d+\.\d+\.\d+$/u;

const jsonDocument = (text) => {
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export const releaseDocumentVersion = (text, key) => jsonDocument(text)?.[key] ?? null;

export const isVersionIncrease = (previous, next) =>
  [previous, next].every((version) => semverPattern.test(version ?? "")) &&
  compareSemver(next, previous) > 0;

export { compareSemver } from "../lib/release-profile-impact.mjs";
