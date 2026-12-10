import fs from "node:fs";
import path from "node:path";
import { testCheckpoint } from "./backup-cli-support.mjs";

const assertDirectorySegment = function assertDirectorySegment(name, label) {
  if (!name || name === "." || name === ".." || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe directory segment: ${name}`);
  }
};

const createDirectory = function createDirectory(name) {
  try {
    fs.mkdirSync(name, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }
};

const restoreParent = function restoreParent(name, label, parentBefore, { sameIdentity, error }) {
  let unwindError = null;

  try {
    process.chdir("..");
    const restoredParent = fs.statSync(".", { bigint: true });

    if (!sameIdentity(parentBefore, restoredParent)) {
      unwindError = new Error(`${label} parent identity changed while unwinding: ${name}`);
    }
  } catch (error_) {
    unwindError = error_;
  }

  if (unwindError) {
    throw new Error(
      `${error.message}; could not return to the verified ${label} parent: ${unwindError.message}`,
      { cause: error },
    );
  }
};

const assertEnteredDirectory = function assertEnteredDirectory(
  { current, before, after, parentBefore, parentAfter },
  { name, label, sameIdentity },
) {
  if (
    !current.isDirectory() ||
    !sameIdentity(before, current) ||
    !sameIdentity(after, current) ||
    !sameIdentity(parentBefore, parentAfter)
  ) {
    throw new Error(`${label} directory identity changed while entering: ${name}`);
  }
};

export const enterVerifiedDirectory = function enterVerifiedDirectory(
  name,
  { checkpoint, create, label },
  sameIdentity,
) {
  assertDirectorySegment(name, label);

  const parentBefore = fs.statSync(".", { bigint: true });
  const childPath = path.resolve(name);

  if (create) {
    createDirectory(name);
  }

  const before = fs.lstatSync(name, { bigint: true });

  if (before.isSymbolicLink() || !before.isDirectory()) {
    throw new Error(`${label} must contain only real directories: ${name}`);
  }

  process.chdir(name);

  try {
    if (checkpoint) {
      testCheckpoint(checkpoint);
    }

    const current = fs.statSync(".", { bigint: true });
    const after = fs.lstatSync(childPath, { bigint: true });
    const parentAfter = fs.statSync("..", { bigint: true });

    assertEnteredDirectory(
      { current, before, after, parentBefore, parentAfter },
      { name, label, sameIdentity },
    );

    return { path: childPath, stat: current };
  } catch (error) {
    restoreParent(name, label, parentBefore, { sameIdentity, error });

    throw error;
  }
};
