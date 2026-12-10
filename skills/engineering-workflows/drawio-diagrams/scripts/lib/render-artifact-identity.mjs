import { sameFileIdentity } from "./artifact-digest.mjs";

export const sameInstalledArtifact = function sameInstalledArtifact(left, right) {
  // Creating the hard link itself updates ctime, so post-install ownership can
  // only compare the stable inode plus content-bearing size and mtime fields.
  return (
    sameFileIdentity(left, right) && left.size === right.size && left.mtimeMs === right.mtimeMs
  );
};

export const isRegularArtifact = (stat) => !stat.isSymbolicLink?.() && stat.isFile?.();
