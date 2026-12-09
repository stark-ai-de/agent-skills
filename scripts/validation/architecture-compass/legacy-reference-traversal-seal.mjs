import fs from "node:fs";
import path from "node:path";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import {
  lstatSymlinkFreePath,
  sameComponentIdentity,
  sameNodeIdentity,
} from "./legacy-reference-paths.mjs";
import { revalidateTraversalWitness } from "./legacy-reference-traversal-witness.mjs";

const matchesSnapshot = function matchesSnapshot(witness, currentPath) {
  return (
    currentPath &&
    witness.identities.length === currentPath.identities.length &&
    witness.identities.every((identity, index) =>
      sameComponentIdentity(identity, currentPath.identities[index]),
    ) &&
    sameFileObservation(witness.directoryStat, currentPath.stat)
  );
};

const inspectSnapshotPath = function inspectSnapshotPath(context, stage) {
  const { root, directory, errors, rel, witness } = context;
  const currentPath = lstatSymlinkFreePath(root, directory, errors);

  if (matchesSnapshot(witness, currentPath)) {
    return true;
  }

  if (currentPath || stage === "during") {
    errors.push(`${rel}: payload directory path changed ${stage} final traversal seal`);
  }

  return false;
};

const restoreDirectory = function restoreDirectory(
  previousDirectory,
  previousStat,
  entered,
  context,
) {
  try {
    process.chdir(previousDirectory);
    const returnedStat = fs.statSync(".", { bigint: true });

    if (previousStat && !sameNodeIdentity(previousStat, returnedStat)) {
      context.errors.push(
        `${context.rel}: final payload traversal seal returned through a different directory`,
      );

      return false;
    }

    return true;
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to restore directory after final payload seal: ${error.message}`,
    );

    if (entered) {
      try {
        process.chdir(previousDirectory);
      } catch {
        // Validation already fails closed with the original restoration error.
      }
    }

    return false;
  }
};

const verifyDirections = function verifyDirections(context) {
  let stable = true;

  for (const direction of ["forward", "reverse"]) {
    if (
      !revalidateTraversalWitness(context.witness, context.errors, direction, {
        invokeHook: context.invokeHook,
      })
    ) {
      stable = false;
    }
  }

  return stable;
};

const sealAnchoredTraversal = function sealAnchoredTraversal(context) {
  const previousDirectory = process.cwd();
  let previousStat;
  let entered = false;
  let stable = true;

  try {
    previousStat = fs.statSync(".", { bigint: true });
    process.chdir(context.directory);
    entered = true;
    const anchoredStat = fs.statSync(".", { bigint: true });

    if (sameFileObservation(context.witness.directoryStat, anchoredStat)) {
      stable = verifyDirections(context);
    } else {
      context.errors.push(
        `${context.rel}: payload directory anchor changed before final traversal seal`,
      );
      stable = false;
    }
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to establish final payload traversal seal: ${error.message}`,
    );
    stable = false;
  } finally {
    if (!restoreDirectory(previousDirectory, previousStat, entered, context)) {
      stable = false;
    }
  }

  return stable;
};

export const revalidatePayloadTraversalSnapshot = function revalidatePayloadTraversalSnapshot(
  root,
  directory,
  witness,
  options,
) {
  if (!witness) {
    return false;
  }

  const resolvedRoot = path.resolve(root);
  const resolvedDirectory = path.resolve(directory);

  const context = {
    root: resolvedRoot,
    directory: resolvedDirectory,
    rel: toPosix(path.relative(resolvedRoot, resolvedDirectory)),
    witness,
    errors: options.errors,
    invokeHook: options.invokeHook ?? true,
  };

  const initialStable = inspectSnapshotPath(context, "before");
  const traversalStable = sealAnchoredTraversal(context);
  const finalStable = inspectSnapshotPath(context, "during");

  return initialStable && traversalStable && finalStable;
};
