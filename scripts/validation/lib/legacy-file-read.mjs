import {
  closeDescriptor,
  readDescriptorBytes,
  openObservedFile,
  statDescriptor,
} from "./legacy-file-descriptors.mjs";
import { entryKind, sameIdentityChain, sha256 } from "./legacy-file-identity.mjs";
import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { normalizedRelativePath, toPosix } from "./legacy-paths.mjs";

const openedFileValid = (opened, inspected, errors, { relativePath, purpose }) => {
  if (!opened.isFile()) {
    errors.push(
      `${relativePath}: opened ${purpose} descriptor must be a regular file; found ${entryKind(opened)}`,
    );

    return false;
  }

  if (!sameNode(inspected.stat, opened)) {
    errors.push(`${relativePath}: file identity or length changed while opening ${purpose}`);

    return false;
  }

  return true;
};

const snapshotStable = ({ completeRead, buffer, completed, opened, inspected, reinspected }) =>
  completeRead &&
  BigInt(buffer.byteLength) === completed.size &&
  sameNode(opened, completed) &&
  sameNode(completed, reinspected.stat) &&
  sameIdentityChain(inspected.identities, reinspected.identities);

const readOpenedFile = ({ descriptor, inspected, errors, hookContext, onPhase }) => {
  const { relativePath, purpose } = hookContext;
  const opened = statDescriptor(descriptor);

  if (!openedFileValid(opened, inspected, errors, hookContext)) {
    return null;
  }

  onPhase("after-open");

  if (opened.size > BigInt(Number.MAX_SAFE_INTEGER)) {
    errors.push(`${relativePath}: ${purpose} is too large for a stable in-memory read`);

    return null;
  }

  const buffer = Buffer.alloc(Number(opened.size));
  const completeRead = readDescriptorBytes(descriptor, buffer);
  onPhase("after-read");

  return { buffer, completeRead, opened };
};

const captureWitness = (descriptor, inspected, errors, options) => {
  const { hookContext, root, validationRootStat, onPhase } = options;
  const { relativePath, purpose, openFlags } = hookContext;
  const read = readOpenedFile({ descriptor, inspected, errors, hookContext, onPhase });

  if (!read) {
    return null;
  }

  const completed = statDescriptor(descriptor);
  const reinspected = inspectSymlinkFree(root, relativePath, errors, { validationRootStat });

  if (!reinspected) {
    return null;
  }

  if (!snapshotStable({ ...read, completed, inspected, reinspected })) {
    errors.push(`${relativePath}: file identity or length changed while reading ${purpose}`);

    return null;
  }

  onPhase("after-revalidate");

  return {
    buffer: read.buffer,
    descriptor,
    identities: reinspected.identities,
    openFlags,
    purpose,
    relativePath: toPosix(inspected.normalized),
    stat: completed,
  };
};

const readAndRetain = (descriptor, inspected, errors, options) => {
  const { hookContext, readWitnesses } = options;
  const { relativePath, purpose } = hookContext;
  let retainDescriptor = false;

  try {
    const witness = captureWitness(descriptor, inspected, errors, options);

    if (!witness) {
      return null;
    }

    const buffer = Buffer.from(witness.buffer);
    const digest = sha256(witness.buffer);

    if (readWitnesses instanceof Map) {
      readWitnesses.set(witness.relativePath, { ...witness, buffer, digest });
    }

    retainDescriptor = Boolean(readWitnesses);

    return witness.buffer;
  } catch (error) {
    errors.push(`${relativePath}: unable to read ${purpose} safely: ${error.message}`);

    return null;
  } finally {
    if (!retainDescriptor) {
      closeDescriptor(descriptor, errors, `${relativePath}: unable to close ${purpose} descriptor`);
    }
  }
};

const fileCandidate = (root, relativePath, errors, { purpose, validationRootStat }) => {
  const inspected = inspectSymlinkFree(root, relativePath, errors, { validationRootStat });

  if (!inspected) {
    return null;
  }

  if (!inspected.stat.isFile()) {
    errors.push(
      `${relativePath}: ${purpose} must be a regular file; found ${entryKind(inspected.stat)}`,
    );

    return null;
  }

  return inspected;
};

const priorWitness = (relativePath, readWitnesses) => {
  const normalized = normalizedRelativePath(relativePath);

  return readWitnesses instanceof Map && normalized ? readWitnesses.get(toPosix(normalized)) : null;
};

export const readRegularFile = (root, relativePath, errors, options = {}) => {
  const {
    purpose = "required file",
    readWitnesses = null,
    testOnlyReadPhaseHook,
    validationRootStat,
  } = options;

  const existing = priorWitness(relativePath, readWitnesses);

  if (existing) {
    return Buffer.from(existing.buffer);
  }

  const inspected = fileCandidate(root, relativePath, errors, { purpose, validationRootStat });

  if (!inspected) {
    return null;
  }

  const file = openObservedFile(inspected, errors, {
    relativePath,
    purpose,
    testOnlyReadPhaseHook,
  });

  if (!file) {
    return null;
  }

  const { descriptor, openFlags, onPhase } = file;

  return readAndRetain(descriptor, inspected, errors, {
    hookContext: { openFlags, relativePath, purpose },
    onPhase,
    root,
    validationRootStat,
    readWitnesses,
  });
};
