import crypto from "node:crypto";

export const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

export const sameNode = (left, right) =>
  left.dev === right.dev &&
  left.ino === right.ino &&
  left.mode === right.mode &&
  left.size === right.size &&
  left.mtimeNs === right.mtimeNs &&
  left.ctimeNs === right.ctimeNs;

export const sameIdentityChain = (left, right) =>
  left.length === right.length &&
  left.every((entry, index) => sameNode(entry.stat, right[index].stat));

export const compareNames = (left, right) => Number(left > right) - Number(left < right);

export const entryKind = (stat) => {
  if (stat.isSymbolicLink()) {
    return "symbolic link";
  }

  if (stat.isFIFO()) {
    return "FIFO";
  }

  if (stat.isSocket()) {
    return "socket";
  }

  if (stat.isCharacterDevice()) {
    return "character device";
  }

  if (stat.isBlockDevice()) {
    return "block device";
  }

  if (stat.isDirectory()) {
    return "directory";
  }

  return stat.isFile() ? "regular file" : "special entry";
};
