import { assertPathSnapshot, capturePathSnapshot } from "./backup-path-security.mjs";
import fs from "node:fs";
import path from "node:path";
import { testCheckpoint } from "./backup-cli-support.mjs";
import { sameIdentity, statIdentity } from "./backup-write-verification.mjs";

const unwindDirectory = (error, parentBefore, { label, name }) => {
  let unwindError;

  try {
    process.chdir("..");

    if (!sameIdentity(parentBefore, fs.statSync(".", { bigint: true }))) {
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

const createDirectory = (name) => {
  try {
    fs.mkdirSync(name, { mode: 0o700 });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }
};

const checkDirectorySegment = (name, label) => {
  if (!name || [".", ".."].includes(name) || name.includes(path.sep)) {
    throw new Error(`${label} has an unsafe directory segment: ${name}`);
  }
};

const verifyEnteredDirectory = ({ childPath, before, parentBefore }, { label, name }) => {
  const current = fs.statSync(".", { bigint: true });
  const after = fs.lstatSync(childPath, { bigint: true });
  const parentAfter = fs.statSync("..", { bigint: true });

  if (
    !current.isDirectory() ||
    !sameIdentity(before, current) ||
    !sameIdentity(after, current) ||
    !sameIdentity(parentBefore, parentAfter)
  ) {
    throw new Error(`${label} directory identity changed while entering: ${name}`);
  }

  return { path: childPath, stat: current };
};

export const enterDirectory = function enterDirectory(
  name,
  { checkpoint = null, create = false, label },
) {
  checkDirectorySegment(name, label);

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

    return verifyEnteredDirectory({ childPath, before, parentBefore }, { label, name });
  } catch (error) {
    unwindDirectory(error, parentBefore, { label, name });
    throw error;
  }
};

export const enterBackupRoot = (filesystemRoot, components) => {
  const filesystemRootSnapshot = capturePathSnapshot(filesystemRoot, "filesystem root");
  process.chdir(filesystemRoot);
  const filesystemRootStat = fs.statSync(".", { bigint: true });

  if (
    !filesystemRootStat.isDirectory() ||
    filesystemRootSnapshot.at(-1)?.identity !== statIdentity(filesystemRootStat)
  ) {
    throw new Error(`filesystem root identity changed while opening: ${filesystemRoot}`);
  }

  for (const component of components) {
    enterDirectory(component, {
      create: true,
      label: "backup root",
    });
  }
};

export const restoreOriginalWorkingDirectory = function restoreOriginalWorkingDirectory(storage) {
  process.chdir(storage.originalCwd);

  if (!sameIdentity(fs.statSync(".", { bigint: true }), storage.originalCwdStat)) {
    throw new Error("original working directory identity changed before restoration");
  }

  assertPathSnapshot(
    storage.originalCwd,
    storage.originalCwdSnapshot,
    "original working directory",
  );
};

export const visitScrubDirectory = (name, { before, parentStat }, visit) => {
  const childPath = path.resolve(name);
  process.chdir(name);

  try {
    const current = fs.statSync(".", { bigint: true });

    if (
      !sameIdentity(before, current) ||
      !sameIdentity(current, fs.lstatSync(childPath, { bigint: true }))
    ) {
      throw new Error(`scrub directory identity changed: ${childPath}`);
    }

    visit();
  } finally {
    process.chdir("..");
  }

  if (!sameIdentity(parentStat, fs.statSync(".", { bigint: true }))) {
    throw new Error("scrub parent identity changed");
  }
};
