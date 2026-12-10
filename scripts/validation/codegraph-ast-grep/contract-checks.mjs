import path from "node:path";

const isRelativePath = (value) =>
  Object(value) !== value &&
  Object.prototype.toString.call(value) === "[object String]" &&
  value.length > 0 &&
  !path.isAbsolute(value);

const escapesScope = (normalized, requiredPrefix) =>
  normalized === ".." ||
  normalized.startsWith(`..${path.sep}`) ||
  (requiredPrefix && !normalized.startsWith(path.normalize(requiredPrefix)));

const validateRepoPath = (errors, label, value, requiredPrefix = "") => {
  if (!isRelativePath(value)) {
    errors.push(`${label}: expected a repository-relative path`);

    return null;
  }

  const normalized = path.normalize(value);

  if (escapesScope(normalized, requiredPrefix)) {
    errors.push(`${label}: path escapes its permitted repository scope`);

    return null;
  }

  return normalized;
};

const requireNear = (errors, label, text, { needle, qualifier, radius, message }) => {
  const flags = needle.flags.includes("g") ? needle.flags : `${needle.flags}g`;
  const globalNeedle = new RegExp(needle.source, flags);
  let found = false;

  for (const match of text.matchAll(globalNeedle)) {
    found = true;
    const start = Math.max(0, match.index - radius);
    const end = Math.min(text.length, match.index + match[0].length + radius);

    if (!qualifier.test(text.slice(start, end))) {
      errors.push(`${label}: ${message}`);
    }
  }

  if (!found) {
    errors.push(`${label}: missing required example matching ${needle}`);
  }
};

export const createContractChecks = (errors) => ({
  validateRepoPath: (label, value, requiredPrefix) =>
    validateRepoPath(errors, label, value, requiredPrefix),

  requirePattern(label, text, pattern, message) {
    if (!pattern.test(text)) {
      errors.push(`${label}: ${message}`);
    }
  },

  forbidPattern(label, text, pattern, message) {
    if (pattern.test(text)) {
      errors.push(`${label}: ${message}`);
    }
  },

  requireNear: (label, text, evidence) => requireNear(errors, label, text, evidence),
});
