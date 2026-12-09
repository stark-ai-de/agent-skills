import crypto from "node:crypto";

const isCallable = (value) => {
  try {
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};

const sortJsonValue = function sortJsonValue(value) {
  if (Array.isArray(value)) {
    return value.map(sortJsonValue);
  }

  if (value !== null && Object(value) === value && !isCallable(value)) {
    const sorted = {};

    for (const key of Object.keys(value).toSorted((left, right) => (left < right ? -1 : 1))) {
      sorted[key] = sortJsonValue(value[key]);
    }

    return sorted;
  }

  return value;
};

export const canonicalJson = function canonicalJson(value) {
  return `${JSON.stringify(sortJsonValue(value), null, 2)}\n`;
};

export const hashBytes = function hashBytes(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
};

export const hashJson = function hashJson(value) {
  return hashBytes(Buffer.from(canonicalJson(value)));
};
