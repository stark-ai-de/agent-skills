import fs from "node:fs";
import path from "node:path";

const ownedByCurrentUser = function ownedByCurrentUser(uid) {
  const currentUser = process.getuid?.();

  return currentUser === undefined || uid === BigInt(currentUser);
};

export const capturePrivateDestinationParent = function capturePrivateDestinationParent(
  destinationRoot,
) {
  const resolvedDestinationRoot = path.resolve(destinationRoot);
  const destinationBasename = path.basename(resolvedDestinationRoot);

  if (!destinationBasename) {
    throw new Error("Clean-copy destination must name an entry within a parent directory.");
  }

  const resolvedParentRoot = path.dirname(resolvedDestinationRoot);
  const canonicalParentRoot = fs.realpathSync.native(resolvedParentRoot);

  if (canonicalParentRoot !== resolvedParentRoot) {
    throw new Error("Clean-copy destination parent must be canonical and symlink-free.");
  }

  const stat = fs.lstatSync(canonicalParentRoot, { bigint: true });

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error("Clean-copy destination parent must be a directory, not a symbolic link.");
  }

  const mode = Number(stat.mode % 0o1000n);

  if (mode !== 0o700) {
    throw new Error("Clean-copy destination parent must have mode 0700.");
  }

  if (!ownedByCurrentUser(stat.uid)) {
    throw new Error("Clean-copy destination parent must be owned by the current process user.");
  }

  return {
    destinationRoot: path.join(canonicalParentRoot, destinationBasename),
    device: stat.dev,
    inode: stat.ino,
    mode,
    parentRoot: canonicalParentRoot,
    uid: stat.uid,
  };
};

export const assertPrivateDestinationParentStable = function assertPrivateDestinationParentStable(
  destinationParent,
) {
  let current;

  try {
    current = capturePrivateDestinationParent(destinationParent.destinationRoot);
  } catch {
    throw new Error("Clean-copy destination parent changed.");
  }

  if (
    current.destinationRoot !== destinationParent.destinationRoot ||
    current.parentRoot !== destinationParent.parentRoot ||
    current.device !== destinationParent.device ||
    current.inode !== destinationParent.inode ||
    current.mode !== destinationParent.mode ||
    current.uid !== destinationParent.uid
  ) {
    throw new Error("Clean-copy destination parent changed.");
  }
};

export const assertDestinationAbsent = function assertDestinationAbsent(destinationRoot) {
  try {
    fs.lstatSync(destinationRoot);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return;
    }

    throw error;
  }

  throw new Error(`Clean-copy destination already exists: ${destinationRoot}`);
};

export const inspectPublishedDestination = function inspectPublishedDestination(destinationRoot) {
  const stat = fs.lstatSync(destinationRoot, { bigint: true });

  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error("Clean-copy published destination is not a directory.");
  }

  return { device: stat.dev, inode: stat.ino };
};

export const directoryIdentityMatches = function directoryIdentityMatches(directoryRoot, identity) {
  let stat;

  try {
    stat = fs.lstatSync(directoryRoot, { bigint: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      return false;
    }

    throw error;
  }

  return (
    stat.isDirectory() &&
    !stat.isSymbolicLink() &&
    stat.dev === identity.device &&
    stat.ino === identity.inode
  );
};
