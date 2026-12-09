import { realpathSync, statSync } from "node:fs";
import nodePath from "node:path";
import { fail } from "./export-errors.mjs";

export const isWithin = function isWithin(parent, candidate) {
  const rel = nodePath.relative(parent, candidate);

  return rel === "" || (rel !== ".." && !rel.startsWith(`..${nodePath.sep}`));
};

export const canonicalDirectory = function canonicalDirectory(input, label) {
  let canonical;
  let stats;

  try {
    canonical = realpathSync(nodePath.resolve(input));
    stats = statSync(canonical);
  } catch {
    fail("INVALID_ROOT", `${label} must name an existing directory`, "io");
  }

  if (!stats.isDirectory()) {
    fail("INVALID_ROOT", `${label} must name an existing directory`, "io");
  }

  return canonical;
};

const isAbsoluteOrUrl = function isAbsoluteOrUrl(value) {
  return (
    nodePath.isAbsolute(value) ||
    [/^[a-zA-Z]:[\\/]/u, /^\\\\/u, /^[a-zA-Z][a-zA-Z\d+.-]*:/u].some((pattern) =>
      pattern.test(value),
    )
  );
};

export const safeRelativePath = function safeRelativePath(value, label, expectedExtension) {
  if (value === Object(value) || value !== String(value) || value.length === 0) {
    fail("INVALID_PATH", `${label} must be a non-empty relative path`);
  }

  if ([...value].some((character) => character.codePointAt(0) < 32 || character === "")) {
    fail("INVALID_PATH", `${label} must not contain control characters`);
  }

  if (isAbsoluteOrUrl(value)) {
    fail("INVALID_PATH", `${label} must be a root-relative repository path`);
  }

  if (expectedExtension && nodePath.extname(value).toLowerCase() !== expectedExtension) {
    fail("INVALID_PATH", `${label} must end in ${expectedExtension}`);
  }

  return value;
};

export const lexicalPath = function lexicalPath(root, value, label) {
  const candidate = nodePath.resolve(root, safeRelativePath(value, label));

  if (!isWithin(root, candidate)) {
    fail("ROOT_ESCAPE", `${label} escapes the declared repository root`);
  }

  return candidate;
};

export const existingRegularFile = function existingRegularFile(
  root,
  value,
  label,
  expectedExtension,
) {
  safeRelativePath(value, label, expectedExtension);
  const candidate = lexicalPath(root, value, label);
  let canonical;
  let stats;

  try {
    canonical = realpathSync(candidate);
    stats = statSync(canonical);
  } catch {
    fail("MISSING_INPUT", `${label} must name an existing regular file`, "io");
  }

  if (!isWithin(root, canonical)) {
    fail("ROOT_ESCAPE", `${label} escapes the declared repository root through a symlink`);
  }

  if (!stats.isFile()) {
    fail("INVALID_INPUT", `${label} must name an existing regular file`, "io");
  }

  return canonical;
};
