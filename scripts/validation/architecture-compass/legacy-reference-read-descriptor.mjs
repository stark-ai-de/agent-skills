import fs from "node:fs";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import { validateReadSnapshot } from "./legacy-reference-read-snapshot.mjs";

const invokeReadHook = function invokeReadHook(context, phase) {
  context.readPhaseHook?.({ ...context.readHookContext, phase });
};

const openDescriptor = function openDescriptor(context) {
  const { openPath, openFlags, errors, rel, symlinkError } = context;
  invokeReadHook(context, "before-open");

  try {
    return fs.openSync(openPath, openFlags);
  } catch (error) {
    if (error?.code === "ELOOP" && symlinkError) {
      errors.push(symlinkError);
    } else {
      errors.push(
        `${rel}: unable to open required file without following symlinks: ${error.message}`,
      );
    }

    return null;
  }
};

const descriptorStat = function descriptorStat(descriptor, context, stage) {
  try {
    return fs.fstatSync(descriptor, { bigint: true });
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to ${stage} the opened descriptor: ${error.message}`,
    );

    return null;
  }
};

const readBytes = function readBytes(descriptor, context) {
  try {
    return fs.readFileSync(descriptor);
  } catch (error) {
    context.errors.push(`${context.rel}: unable to read the opened descriptor: ${error.message}`);

    return null;
  }
};

const inspectDescriptor = function inspectDescriptor(descriptor, context) {
  const { errors, initial, rel } = context;
  const openedStat = descriptorStat(descriptor, context, "inspect");

  if (!openedStat) {
    return null;
  }

  if (!openedStat.isFile()) {
    errors.push(`${rel}: opened descriptor is not a regular file`);

    return null;
  }

  if (!sameFileObservation(initial.stat, openedStat)) {
    errors.push(`${rel}: file identity changed while opening the descriptor`);

    return null;
  }

  invokeReadHook(context, "after-open");
  const buffer = readBytes(descriptor, context);

  if (!buffer) {
    return null;
  }

  invokeReadHook(context, "after-read");
  const completedStat = descriptorStat(descriptor, context, "re-inspect");

  if (!completedStat) {
    return null;
  }

  const completed = validateReadSnapshot(initial, openedStat, { completedStat, buffer }, context);

  return completed ? { buffer, completed, completedStat } : null;
};

const retainResult = function retainResult(descriptor, snapshot, context) {
  const { buffer, completed, completedStat } = snapshot;

  if (context.anchoredParent) {
    context.retained = true;

    return { buffer, descriptor, identities: completed.identities, stat: completedStat };
  }

  if (Array.isArray(context.retainedRecords)) {
    context.retained = true;
    context.retainedRecords.push({
      buffer,
      descriptor,
      file: context.resolvedFile,
      identities: completed.identities,
      stat: completedStat,
    });
  }

  return buffer;
};

const closeDescriptor = function closeDescriptor(descriptor, context) {
  try {
    fs.closeSync(descriptor);
  } catch (error) {
    context.errors.push(`${context.rel}: unable to close the opened descriptor: ${error.message}`);
  }
};

export const readOpenedReference = function readOpenedReference(context) {
  const descriptor = openDescriptor(context);

  if (descriptor === null) {
    return null;
  }

  context.retained = false;

  try {
    const snapshot = inspectDescriptor(descriptor, context);

    return snapshot ? retainResult(descriptor, snapshot, context) : null;
  } finally {
    if (!context.retained) {
      closeDescriptor(descriptor, context);
    }
  }
};
