import {
  closeDescriptor,
  readDescriptorBytes,
  statDescriptor,
} from "./legacy-file-descriptors.mjs";
import { sameIdentityChain, compareNames, sha256 } from "./legacy-file-identity.mjs";
import { sameFileObservation as sameNode } from "./file-observation.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { resolveInside } from "./legacy-paths.mjs";

export const closeReadWitnesses = (witnesses, errors) => {
  for (const witness of witnesses.values()) {
    if (witness.descriptor === null) {
      continue;
    }

    try {
      closeDescriptor(
        witness.descriptor,
        errors,
        `${witness.relativePath}: unable to close retained validation descriptor`,
        { ignoreBadDescriptor: true },
      );
    } finally {
      witness.descriptor = null;
    }
  }
};

const matchesSnapshot = (witness, descriptorStat, current) =>
  current &&
  sameNode(witness.stat, descriptorStat) &&
  sameNode(descriptorStat, current.stat) &&
  sameIdentityChain(witness.identities, current.identities);

const reportChangedIdentity = (witness, errors) => {
  errors.push(`${witness.relativePath}: file identity changed after its validated snapshot`);
};

const inspectWitness = (witness, errors) => {
  try {
    return statDescriptor(witness.descriptor);
  } catch (error) {
    errors.push(
      `${witness.relativePath}: unable to inspect retained validation descriptor: ${error.message}`,
    );

    return null;
  }
};

const sealedContentStable = ({ completeRead, descriptorStat, sealedStat, buffer, witness }) =>
  completeRead && sameNode(descriptorStat, sealedStat) && sha256(buffer) === witness.digest;

const sealWitness = (witness, inspectPath, errors) => {
  const descriptorStat = inspectWitness(witness, errors);

  if (!descriptorStat) {
    return;
  }

  const current = inspectPath();

  if (!current) {
    return;
  }

  if (!matchesSnapshot(witness, descriptorStat, current)) {
    reportChangedIdentity(witness, errors);

    return;
  }

  const { descriptor, buffer } = witness;

  try {
    const completeRead = readDescriptorBytes(descriptor, buffer);
    const sealedStat = statDescriptor(descriptor);
    const completed = inspectPath();

    if (!matchesSnapshot(witness, sealedStat, completed)) {
      reportChangedIdentity(witness, errors);
    }

    if (!sealedContentStable({ completeRead, descriptorStat, sealedStat, buffer, witness })) {
      errors.push(`${witness.relativePath}: file content changed after its validated snapshot`);
    }
  } catch (error) {
    errors.push(
      `${witness.relativePath}: unable to seal retained validation descriptor: ${error.message}`,
    );
  }
};

const sealPass = (pass, { root, errors, rootStat, hook }) => {
  for (const witness of pass) {
    const { relativePath, openFlags } = witness;

    if (hook) {
      hook({
        file: resolveInside(root, relativePath),
        openFlags,
        phase: "before-final-seal",
        relativePath,
      });
    }

    sealWitness(
      witness,
      () => inspectSymlinkFree(root, relativePath, errors, { validationRootStat: rootStat }),
      errors,
    );
  }
};

export const sealReadWitnesses = (
  root,
  witnesses,
  errors,
  { testOnlyReadPhaseHook, validationRootStat },
) => {
  const ordered = [...witnesses.values()].toSorted((left, right) =>
    compareNames(left.relativePath, right.relativePath),
  );

  try {
    sealPass(ordered, { root, errors, rootStat: validationRootStat, hook: testOnlyReadPhaseHook });
    sealPass(ordered.toReversed(), { root, errors, rootStat: validationRootStat });
  } finally {
    closeReadWitnesses(witnesses, errors);
  }
};
