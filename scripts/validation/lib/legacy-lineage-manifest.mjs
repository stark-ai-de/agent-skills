import { TextDecoder } from "node:util";

import { readRegularFile } from "./legacy-file-read.mjs";
import { hasExactKeys, isRecord } from "./legacy-lineage-values.mjs";

const strictUtf8Decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export const decodeUtf8 = function decodeUtf8(
  value,
  label,
  errors,
  failure = `${label}: must be valid UTF-8`,
) {
  try {
    return strictUtf8Decoder.decode(value);
  } catch {
    errors.push(failure);

    return null;
  }
};

const rootKeys = ["schema", "sourceCommit", "baselineDirectory", "cases"];

const parseManifest = function parseManifest(bytes, context) {
  const { decodeUtf8: decode, errors, manifestRelative } = context;

  if (!bytes) {
    return { manifest: null, parsed: false };
  }

  const text = decode(
    bytes,
    manifestRelative,
    errors,
    `${manifestRelative}: manifest must be valid UTF-8`,
  );

  if (text === null) {
    return { manifest: null, parsed: false };
  }

  try {
    return { manifest: JSON.parse(text), parsed: true };
  } catch (error) {
    errors.push(`${manifestRelative}: invalid JSON (${error.message})`);

    return { manifest: null, parsed: false };
  }
};

const validateManifest = function validateManifest(manifest, context) {
  const { errors, expectedBaselineDirectory, expectedSourceCommit, manifestRelative } = context;

  if (!hasExactKeys(manifest, rootKeys)) {
    errors.push(`${manifestRelative}: must use the exact legacy-case lineage root schema`);
  }

  if (manifest.schema !== 1) {
    errors.push(`${manifestRelative}: schema must be 1`);
  }

  if (manifest.sourceCommit !== expectedSourceCommit) {
    errors.push(
      `${manifestRelative}: sourceCommit must be the reviewed HEAD ${expectedSourceCommit}`,
    );
  }

  if (manifest.baselineDirectory !== expectedBaselineDirectory) {
    errors.push(`${manifestRelative}: baselineDirectory must be ${expectedBaselineDirectory}`);
  }

  if (!Array.isArray(manifest.cases)) {
    errors.push(`${manifestRelative}: cases must be an array`);
    manifest.cases = [];
  }
};

export const readLineageManifest = function readLineageManifest(context) {
  const {
    root,
    manifestRelative,
    errors,
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  } = context;

  const bytes = readRegularFile(root, manifestRelative, errors, {
    purpose: "legacy-case lineage manifest",
    readWitnesses,
    testOnlyReadPhaseHook,
    validationRootStat,
  });

  const { manifest, parsed } = parseManifest(bytes, context);

  if (!isRecord(manifest)) {
    if (parsed) {
      errors.push(`${manifestRelative}: must use the exact legacy-case lineage root schema`);
    }

    return null;
  }

  validateManifest(manifest, context);

  return { manifest, bytes };
};
