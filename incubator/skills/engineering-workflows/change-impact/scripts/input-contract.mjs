import path from "node:path";

export const requireValue = (condition, message) => {
  if (!condition) {
    throw new Error(message);
  }
};

export const isNonnegativeInteger = (value) => Number.isSafeInteger(value) && value >= 0;

const isPrimitiveString = (value) => value !== Object(value) && value === String(value);

export const text = (value, label, limit = 4000) => {
  requireValue(
    isPrimitiveString(value) && value.trim() && Buffer.byteLength(value) <= limit,
    `Invalid ${label}`,
  );

  return value;
};

const hasControlCharacter = (value) => {
  for (const character of value) {
    if (character.codePointAt(0) < 32) {
      return true;
    }
  }

  return false;
};

const isContainedPath = (value) =>
  !path.posix.isAbsolute(value) &&
  !value.includes("\\") &&
  !value.includes(":") &&
  !value.split("/").some((part) => part === ".." || part === ".git" || !part) &&
  !hasControlCharacter(value);

export const relative = (value) => {
  text(value, "relative path", 1000);
  requireValue(isContainedPath(value), "Path must stay inside the repository");

  return value.replace(/^\.\//u, "");
};

export const integer = (value, fallback, max) => {
  const result = value ?? fallback;

  requireValue(Number.isInteger(result) && result > 0 && result <= max, "Invalid collection limit");

  return result;
};
