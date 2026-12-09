import fs from "node:fs";
import path from "node:path";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { lstatSymlinkFreePath, sameComponentIdentity } from "./legacy-reference-paths.mjs";

const relative = (root, value) => toPosix(path.relative(root, value));

const descriptorStat = function descriptorStat(record, context, stage) {
  try {
    return fs.fstatSync(record.descriptor, { bigint: true });
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to ${stage} retained ${context.kind} descriptor: ${error.message}`,
    );

    return null;
  }
};

const matchesRecordPath = function matchesRecordPath(record, observedPath, stat) {
  return (
    observedPath &&
    record.identities.length === observedPath.identities.length &&
    record.identities.every((identity, index) =>
      sameComponentIdentity(identity, observedPath.identities[index]),
    ) &&
    sameFileObservation(stat, observedPath.stat)
  );
};

const readRetainedBytes = function readRetainedBytes(record, stat, context) {
  try {
    const buffer = Buffer.alloc(Number(stat.size));
    let offset = 0;

    while (offset < buffer.byteLength) {
      const read = fs.readSync(
        record.descriptor,
        buffer,
        offset,
        buffer.byteLength - offset,
        offset,
      );

      if (read === 0) {
        throw new Error(`unexpected EOF at byte ${offset}`);
      }

      offset += read;
    }

    return buffer;
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to read retained ${context.kind} descriptor: ${error.message}`,
    );

    return null;
  }
};

const verifyCompletedRecord = function verifyCompletedRecord(record, openedStat, buffer, context) {
  const completedStat = descriptorStat(record, context, "re-inspect");

  if (!completedStat) {
    return false;
  }

  if (
    !sameFileObservation(openedStat, completedStat) ||
    BigInt(buffer.byteLength) !== completedStat.size
  ) {
    context.errors.push(
      `${context.rel}: retained ${context.kind} descriptor changed while sealing snapshot bytes`,
    );

    return false;
  }

  const completedPath = lstatSymlinkFreePath(context.root, record.file, context.errors, {
    symlinkError: context.symlinkError,
  });

  if (!matchesRecordPath(record, completedPath, completedStat)) {
    context.errors.push(
      `${context.rel}: current ${context.kind} path changed while sealing snapshot bytes`,
    );

    return false;
  }

  return true;
};

const sealRetainedRecord = function sealRetainedRecord(root, record, errors, options) {
  const { kind, symlinkError } = options;
  const context = { rel: relative(root, record.file), kind, errors, root, symlinkError };
  const openedStat = descriptorStat(record, context, "inspect");

  if (!openedStat) {
    return null;
  }

  if (!openedStat.isFile() || openedStat.size > BigInt(Number.MAX_SAFE_INTEGER)) {
    errors.push(`${context.rel}: retained ${kind} descriptor cannot be sealed as a regular file`);

    return null;
  }

  const openedPath = lstatSymlinkFreePath(root, record.file, errors, { symlinkError });

  if (!matchesRecordPath(record, openedPath, openedStat)) {
    errors.push(
      `${context.rel}: retained ${kind} descriptor no longer matches the current ${kind} path`,
    );

    return null;
  }

  const buffer = readRetainedBytes(record, openedStat, context);

  if (!buffer) {
    return null;
  }

  if (!verifyCompletedRecord(record, openedStat, buffer, context)) {
    return null;
  }

  return { buffer, file: record.file };
};

export const sealPayloadRecord = function sealPayloadRecord(root, record, errors) {
  const rel = relative(root, record.file);

  return sealRetainedRecord(root, record, errors, {
    kind: "payload",
    symlinkError: `${rel}: repo-only legacy-reference evidence custody cannot be verified through skill-payload symlinks`,
  });
};

export const sealSemanticRecord = function sealSemanticRecord(root, record, errors) {
  const rel = relative(root, record.file);

  const sealed = sealRetainedRecord(root, record, errors, {
    kind: "semantic",
    symlinkError: `${rel}: validated semantic path must remain symlink-free`,
  });

  if (sealed && !sealed.buffer.equals(record.buffer)) {
    errors.push(`${rel}: validated semantic bytes changed after the original snapshot`);

    return null;
  }

  return sealed;
};
