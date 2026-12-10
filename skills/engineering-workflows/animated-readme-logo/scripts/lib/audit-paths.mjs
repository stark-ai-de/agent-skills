import path from "node:path";
import { auditFailure } from "./audit-errors.mjs";

export const isLocalAsset = function isLocalAsset(value) {
  if (!value || value.startsWith("#") || value.startsWith("<")) {
    return false;
  }

  if (/^[A-Za-z][A-Za-z0-9+.-]*:/u.test(value) && !/^[A-Za-z]:[\\/]/u.test(value)) {
    return false;
  }

  return true;
};

const hasHtmlCharacterReference = function hasHtmlCharacterReference(value) {
  return /&#(?:[xX][0-9A-Fa-f]+|[0-9]+);?|&[A-Za-z][A-Za-z0-9]+;/u.test(value);
};

export const stripQueryHash = function stripQueryHash(value) {
  const [queryless] = value.split("?");

  if (hasHtmlCharacterReference(queryless)) {
    return queryless;
  }

  return queryless.split("#")[0];
};

const decodedPath = function decodedPath(value, label) {
  let decoded = value;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    let next;

    try {
      next = decodeURIComponent(decoded);
    } catch {
      throw auditFailure(`${label} contains invalid percent encoding`, "INVALID_PERCENT_ENCODING");
    }

    if (next === decoded) {
      break;
    }

    decoded = next;
  }

  if (/%[0-9a-f]{2}/iu.test(decoded)) {
    throw auditFailure(`${label} is over-encoded`, "OVER_ENCODED_PATH");
  }

  if (hasHtmlCharacterReference(decoded)) {
    throw auditFailure(
      `${label} contains an ambiguous HTML character reference`,
      "AMBIGUOUS_CHARACTER_REFERENCE",
    );
  }

  if (
    [...decoded].some((character) => {
      const code = character.codePointAt(0);

      return code < 0x20 || code === 0x7f;
    })
  ) {
    throw auditFailure(`${label} contains control characters`, "CONTROL_CHARACTER");
  }

  if (decoded !== decoded.trim()) {
    throw auditFailure(`${label} contains URL whitespace`, "URL_WHITESPACE");
  }

  return decoded.replaceAll("\\", "/");
};

export const relativeAssetPath = function relativeAssetPath(value, label) {
  const decoded = decodedPath(value, label);

  if (
    !decoded ||
    decoded.startsWith("/") ||
    decoded.startsWith("//") ||
    /^[A-Za-z][A-Za-z0-9+.-]*:/u.test(decoded) ||
    path.posix.isAbsolute(decoded) ||
    path.win32.isAbsolute(decoded)
  ) {
    throw auditFailure(`${label} must be a relative repository path`, "ABSOLUTE_OR_REMOTE_PATH");
  }

  return decoded;
};

export const isWithin = function isWithin(rootPath, candidatePath) {
  const relative = path.relative(rootPath, candidatePath);

  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== "..");
};
