import path from "node:path";

import { stableOpenFlags } from "../lib/legacy-file-descriptors.mjs";
import { isRecord, isText } from "../lib/legacy-lineage-values.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { decodeUtf8 } from "./legacy-reference-content.mjs";
import { readOpenedReference } from "./legacy-reference-read-descriptor.mjs";
import { inspectInitialRead } from "./legacy-reference-read-initial.mjs";

const relative = (root, value) => toPosix(path.relative(root, value));

export const resolveInside = function resolveInside(root, repoRelative) {
  if (!isText(repoRelative) || repoRelative.length === 0 || path.isAbsolute(repoRelative)) {
    return null;
  }

  const resolved = path.resolve(root, repoRelative);

  return resolved.startsWith(`${path.resolve(root)}${path.sep}`) ? resolved : null;
};

const normalizeReadOptions = function normalizeReadOptions({
  anchoredLeafName = null,
  anchoredParent = null,
  readPhaseHook = null,
  retainedRecords = null,
  symlinkError = null,
} = {}) {
  return { anchoredLeafName, anchoredParent, readPhaseHook, retainedRecords, symlinkError };
};

export const readRegularFile = function readRegularFile(root, file, errors, options) {
  const { anchoredLeafName, anchoredParent, readPhaseHook, retainedRecords, symlinkError } =
    normalizeReadOptions(options);

  const resolvedRoot = path.resolve(root);
  const resolvedFile = path.resolve(file);
  const rel = relative(resolvedRoot, resolvedFile);

  const inspected = inspectInitialRead({
    anchoredLeafName,
    anchoredParent,
    errors,
    rel,
    resolvedRoot,
    resolvedFile,
    symlinkError,
  });

  if (!inspected) {
    return null;
  }

  const { initial, openPath } = inspected;
  const openFlags = stableOpenFlags();

  if (openFlags === null) {
    errors.push(
      `${rel}: unable to open required file because O_NOFOLLOW or O_NONBLOCK is unavailable`,
    );

    return null;
  }

  return readOpenedReference({
    anchoredLeafName,
    anchoredParent,
    errors,
    initial,
    openFlags,
    openPath,
    readHookContext: { file: resolvedFile, openFlags, relativePath: rel },
    readPhaseHook,
    rel,
    resolvedRoot,
    resolvedFile,
    retainedRecords,
    symlinkError,
  });
};

export const readJson = function readJson(root, relativePath, errors, readOptions) {
  const file = path.join(root, relativePath);
  const value = readRegularFile(root, file, errors, readOptions);

  if (!value) {
    return null;
  }

  const label = toPosix(relativePath);
  const text = decodeUtf8(value, label, errors);

  if (text === null) {
    return null;
  }

  try {
    const parsed = JSON.parse(text);

    if (!isRecord(parsed)) {
      errors.push(`${label}: top level must be a JSON object`);

      return null;
    }

    return parsed;
  } catch (error) {
    errors.push(`${label}: invalid JSON: ${error.message}`);

    return null;
  }
};
