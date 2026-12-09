import fs from "node:fs";
import path from "node:path";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import { toPosix } from "../lib/legacy-paths.mjs";
import { sameNodeIdentity } from "./legacy-reference-paths.mjs";

const relative = (root, value) => toPosix(path.relative(root, value));

export const directoryEntrySignature = function directoryEntrySignature(entries) {
  return entries.map((entry) => {
    let kind = "special";

    if (entry.isDirectory()) {
      kind = "directory";
    } else if (entry.isFile()) {
      kind = "file";
    } else if (entry.isSymbolicLink()) {
      kind = "symlink";
    }

    return `${kind}\0${entry.name}`;
  });
};

const revalidateLocalTraversalWitness = function revalidateLocalTraversalWitness(witness, errors) {
  let stable = true;
  let currentStat;

  try {
    currentStat = fs.statSync(".", { bigint: true });

    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name, "en"));

    if (
      !sameFileObservation(witness.directoryStat, currentStat) ||
      JSON.stringify(witness.entrySignature) !== JSON.stringify(directoryEntrySignature(entries))
    ) {
      errors.push(
        `${witness.relativePath}: directory changed before payload traversal publication`,
      );
      stable = false;
    }
  } catch (error) {
    errors.push(
      `${witness.relativePath}: unable to revalidate payload traversal witness: ${error.message}`,
    );

    return { stable: false, stat: null };
  }

  for (const record of witness.files) {
    try {
      const stat = fs.lstatSync(record.leafName, { bigint: true });

      if (!stat.isFile() || !sameFileObservation(record.stat, stat)) {
        errors.push(
          `${relative(witness.root, record.file)}: payload leaf changed after descriptor read before traversal publication`,
        );
        stable = false;
      }
    } catch (error) {
      errors.push(
        `${relative(witness.root, record.file)}: unable to revalidate payload leaf before traversal publication: ${error.message}`,
      );
      stable = false;
    }
  }

  return { stable, stat: currentStat };
};

const restoreParent = function restoreParent(child, currentStat, errors) {
  try {
    process.chdir("..");
    const returnedStat = fs.statSync(".", { bigint: true });

    if (!sameNodeIdentity(currentStat, returnedStat)) {
      errors.push(
        `${child.relativePath}: witness revalidation returned through a different parent`,
      );

      return false;
    }

    return true;
  } catch (error) {
    errors.push(
      `${child.relativePath}: unable to restore parent after witness revalidation: ${error.message}`,
    );

    return false;
  }
};

const isCurrentChild = function isCurrentChild(child, errors) {
  const leafStat = fs.lstatSync(child.entryName, { bigint: true });

  if (
    leafStat.isSymbolicLink() ||
    !leafStat.isDirectory() ||
    !sameFileObservation(child.directoryStat, leafStat)
  ) {
    errors.push(
      `${child.relativePath}: child directory changed before payload traversal publication`,
    );

    return false;
  }

  return true;
};

const invokeChildHook = function invokeChildHook(witness, child, direction) {
  witness.readPhaseHook?.({
    direction,
    file: path.join(witness.root, child.relativePath),
    phase: "before-witness-child-revalidation",
    relativePath: child.relativePath,
  });
};

const revalidateChild = function revalidateChild(child, context) {
  const { witness, errors, direction, invokeHook, currentStat } = context;
  let entered = false;
  let stable = true;

  try {
    if (!isCurrentChild(child, errors)) {
      return false;
    }

    if (invokeHook) {
      invokeChildHook(witness, child, direction);
    }

    process.chdir(child.entryName);
    entered = true;
    const anchoredStat = fs.statSync(".", { bigint: true });

    if (!sameFileObservation(child.directoryStat, anchoredStat)) {
      errors.push(
        `${child.relativePath}: child directory anchor changed before payload traversal publication`,
      );
      stable = false;
    } else if (!revalidateTraversalWitness(child, errors, direction, { invokeHook })) {
      stable = false;
    }
  } catch (error) {
    errors.push(
      `${child.relativePath}: unable to enter child for payload witness revalidation: ${error.message}`,
    );
    stable = false;
  } finally {
    if (entered && !restoreParent(child, currentStat, errors)) {
      stable = false;
    }
  }

  return stable;
};

export const revalidateTraversalWitness = function revalidateTraversalWitness(
  witness,
  errors,
  direction,
  { invokeHook = true } = {},
) {
  const initialLocal = revalidateLocalTraversalWitness(witness, errors);
  let { stable } = initialLocal;
  const currentStat = initialLocal.stat;

  if (!currentStat) {
    return false;
  }

  const children = direction === "reverse" ? witness.children.toReversed() : witness.children;

  for (const child of children) {
    if (!revalidateChild(child, { witness, errors, direction, invokeHook, currentStat })) {
      stable = false;
    }
  }

  if (!revalidateLocalTraversalWitness(witness, errors).stable) {
    stable = false;
  }

  return stable;
};
