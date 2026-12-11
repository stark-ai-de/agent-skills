import fs from "node:fs";
import path from "node:path";

export const inspectRepositoryRootIdentityChain = function inspectRepositoryRootIdentityChain(
  repositoryRoot,
) {
  const parsedRoot = path.parse(repositoryRoot).root;
  const relativeRoot = path.relative(parsedRoot, repositoryRoot);
  const parts = relativeRoot ? relativeRoot.split(path.sep) : [];
  const components = [];
  let current = parsedRoot;

  for (let index = 0; index <= parts.length; index += 1) {
    if (index > 0) {
      current = path.join(current, parts[index - 1]);
    }

    const stat = fs.lstatSync(current, { bigint: true });

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Clean-copy repository root identity chain contains a symbolic link at component ${index}.`,
      );
    }

    if (!stat.isDirectory()) {
      throw new Error(
        `Clean-copy repository root identity chain contains a non-directory at component ${index}.`,
      );
    }

    components.push({
      device: stat.dev,
      inode: stat.ino,
      mode: stat.mode,
      path: index === parts.length ? "." : `<repository-root:${index}>`,
    });
  }

  return components;
};

const candidateStat = function candidateStat(source) {
  try {
    return fs.lstatSync(source, { bigint: true });
  } catch (error) {
    if (error?.code === "ENOENT") {
      return null;
    }

    throw error;
  }
};

export const inspectCandidateSource = function inspectCandidateSource(
  repositoryRoot,
  candidatePath,
) {
  const parts = candidatePath.split("/");
  const components = inspectRepositoryRootIdentityChain(repositoryRoot);
  let source = repositoryRoot;
  let sourceStat;

  for (const [index, part] of parts.entries()) {
    source = path.join(source, part);
    const stat = candidateStat(source);

    if (!stat) {
      return null;
    }

    const componentPath = parts.slice(0, index + 1).join("/");

    if (stat.isSymbolicLink()) {
      throw new Error(
        `Clean-copy candidate path contains a symbolic link at ${componentPath}: ${candidatePath}`,
      );
    }

    if (index < parts.length - 1 && !stat.isDirectory()) {
      throw new Error(
        `Clean-copy candidate parent is not a directory at ${componentPath}: ${candidatePath}`,
      );
    }

    components.push({
      device: stat.dev,
      inode: stat.ino,
      mode: stat.mode,
      path: componentPath,
    });
    sourceStat = stat;
  }

  if (!sourceStat.isFile()) {
    throw new Error(`Clean-copy candidate is not a regular file: ${candidatePath}`);
  }

  return { candidatePath, components, source, sourceStat };
};

const sameComponentIdentity = function sameComponentIdentity(left, right) {
  return left.device === right.device && left.inode === right.inode && left.mode === right.mode;
};

export const sameIdentityChain = function sameIdentityChain(left, right) {
  return (
    left.length === right.length &&
    left.every((component, index) => sameComponentIdentity(component, right[index]))
  );
};

export const assertCandidateIdentity = function assertCandidateIdentity(expected, current) {
  if (!current) {
    throw new Error(`Clean-copy candidate disappeared before copy: ${expected.candidatePath}`);
  }

  if (!sameIdentityChain(expected.components, current.components)) {
    throw new Error(`Clean-copy candidate path changed before copy: ${expected.candidatePath}`);
  }
};

export const sameFileObservation = function sameFileObservation(left, right) {
  return (
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.mode === right.mode &&
    left.nlink === right.nlink &&
    left.size === right.size &&
    left.mtimeNs === right.mtimeNs &&
    left.ctimeNs === right.ctimeNs
  );
};
