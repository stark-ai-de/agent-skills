import { bindChildDirectory } from "./export-directory-child.mjs";
import {
  outputDirectoryIdentity,
  descriptorDirectoryRoot,
  directoryOpenFlags,
  descriptorPath,
} from "./export-directory-handles.mjs";
import { closeSync, fstatSync, lstatSync, mkdtempSync, openSync, realpathSync } from "node:fs";
import nodePath from "node:path";
import { fail } from "./export-errors.mjs";
import { isWithin } from "./export-paths.mjs";
import { removeAnchoredStageDirectory, TransactionalOutputError } from "./transactional-output.mjs";

const parentComponents = function parentComponents(root, outputPath, label) {
  const parent = nodePath.dirname(outputPath);
  const parentRelative = nodePath.relative(root, parent);

  if (parentRelative === ".." || parentRelative.startsWith(`..${nodePath.sep}`)) {
    fail("ROOT_ESCAPE", `${label} parent escapes the declared repository root`, "io");
  }

  return parentRelative === "" || parentRelative === "."
    ? []
    : parentRelative.split(nodePath.sep).filter(Boolean);
};

const bindComponents = function bindComponents(context, handle) {
  const { root, components, descriptorDirectory, directoryFlags, label } = context;
  let current = root;

  for (const component of components) {
    const next = nodePath.join(current, component);
    const anchored = `${descriptorDirectory}/${handle.descriptor}/${component}`;
    const childDescriptor = bindChildDirectory({ root, next, anchored, directoryFlags, label });

    closeSync(handle.descriptor);
    handle.descriptor = childDescriptor;
    current = next;
  }
};

const checkedParent = function checkedParent(root, outputPath, label, descriptor) {
  const identity = outputParentIdentity(root, outputPath, label);
  const descriptorStats = fstatSync(descriptor);

  if (identity.dev !== descriptorStats.dev || identity.ino !== descriptorStats.ino) {
    fail("INVALID_OUTPUT", `${label} parent changed before it could be bound`, "io");
  }

  return identity;
};

export const ensureOutputParent = function ensureOutputParent(root, outputPath, label) {
  const components = parentComponents(root, outputPath, label);
  const descriptorDirectory = descriptorDirectoryRoot();

  if (!descriptorDirectory) {
    fail(
      "INVALID_OUTPUT",
      `${label} cannot be mutated safely because this platform has no descriptor-directory view`,
      "io",
    );
  }

  const directoryFlags = directoryOpenFlags();
  const handle = { descriptor: undefined };

  try {
    handle.descriptor = openSync(root, directoryFlags);
    bindComponents({ root, components, descriptorDirectory, directoryFlags, label }, handle);
    const identity = checkedParent(root, outputPath, label, handle.descriptor);

    return {
      ...identity,
      root,
      descriptor: handle.descriptor,
      anchorPath: `${descriptorDirectory}/${handle.descriptor}`,
    };
  } catch (error) {
    if (handle.descriptor !== undefined) {
      closeSync(handle.descriptor);
    }

    throw error;
  }
};

export const createAnchoredStage = function createAnchoredStage(parent, prefix, label) {
  let entryPath;
  let descriptor;

  try {
    entryPath = mkdtempSync(nodePath.join(parent.anchorPath, prefix));
    const name = nodePath.basename(entryPath);
    const stagePath = nodePath.join(parent.canonicalParent, name);
    descriptor = openSync(entryPath, directoryOpenFlags());
    const descriptorStats = fstatSync(descriptor);
    const lexical = outputDirectoryIdentity(parent.root, stagePath, label);

    if (lexical.dev !== descriptorStats.dev || lexical.ino !== descriptorStats.ino) {
      fail("INVALID_OUTPUT", `${label} changed while it was being bound`, "io");
    }

    return {
      lexicalPath: stagePath,
      entryPath,
      descriptor,
      anchorPath: descriptorPath(descriptor),
    };
  } catch (error) {
    if (descriptor !== undefined) {
      closeSync(descriptor);
    }

    if (entryPath) {
      try {
        removeAnchoredStageDirectory({ anchorPath: parent.anchorPath, entryPath }, []);
      } catch {
        // The caller will report the primary stage-creation failure. The entry is anchored
        // below a held parent descriptor, so refusing recursive cleanup cannot touch a peer.
      }
    }

    throw error;
  }
};

const outputParentIdentity = function outputParentIdentity(root, outputPath, label) {
  let canonicalParent;
  let stats;

  try {
    canonicalParent = realpathSync(nodePath.dirname(outputPath));
    stats = lstatSync(canonicalParent);
  } catch {
    fail("INVALID_OUTPUT", `${label} parent could not be inspected`, "io");
  }

  if (!stats.isDirectory()) {
    fail("INVALID_OUTPUT", `${label} parent must remain a directory`, "io");
  }

  if (!isWithin(root, canonicalParent)) {
    fail("ROOT_ESCAPE", `${label} parent escaped the declared repository root`, "io");
  }

  return { canonicalParent, dev: stats.dev, ino: stats.ino, label };
};

export const assertOutputParentStable = function assertOutputParentStable(
  root,
  outputPath,
  expected,
) {
  let current;

  try {
    current = outputParentIdentity(root, outputPath, expected.label);
  } catch {
    throw new TransactionalOutputError(
      "OUTPUT_ROLLBACK_INCOMPLETE",
      "an output parent changed during export; staged files were retained for manual recovery",
      { preserveStageDirectories: true },
    );
  }

  if (
    current.canonicalParent !== expected.canonicalParent ||
    current.dev !== expected.dev ||
    current.ino !== expected.ino
  ) {
    throw new TransactionalOutputError(
      "OUTPUT_ROLLBACK_INCOMPLETE",
      "an output parent changed during export; staged files were retained for manual recovery",
      { preserveStageDirectories: true },
    );
  }
};
