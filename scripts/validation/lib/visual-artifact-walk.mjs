import fs from "node:fs";
import path from "node:path";

const DEFAULT_WALK_LIMITS = Object.freeze({
  maxDepth: 64,
  maxEntries: 4096,
  maxFiles: 1024,
});

const positiveLimit = function positiveLimit(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive safe integer`);
  }

  return value;
};

export const walkFiles = function walkFiles(dir, predicate, options = {}) {
  const visit = function visit(current, depth) {
    if (depth > limits.maxDepth) {
      throw new Error(`file walk exceeds maximum depth ${limits.maxDepth}`);
    }

    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      entryCount += 1;

      if (entryCount > limits.maxEntries) {
        throw new Error(`file walk exceeds maximum entry count ${limits.maxEntries}`);
      }

      const full = path.join(current, entry.name);

      // Dirent types are exclusive, so symlinks match neither branch below.
      if (entry.isDirectory()) {
        visit(full, depth + 1);
        continue;
      }

      if (!entry.isFile() || !predicate(full)) {
        continue;
      }

      files.push(full);

      if (files.length > limits.maxFiles) {
        throw new Error(`file walk exceeds maximum file count ${limits.maxFiles}`);
      }
    }
  };

  if (!fs.existsSync(dir)) {
    return [];
  }

  const limits = {
    maxDepth: positiveLimit(options.maxDepth ?? DEFAULT_WALK_LIMITS.maxDepth, "maxDepth"),
    maxEntries: positiveLimit(options.maxEntries ?? DEFAULT_WALK_LIMITS.maxEntries, "maxEntries"),
    maxFiles: positiveLimit(options.maxFiles ?? DEFAULT_WALK_LIMITS.maxFiles, "maxFiles"),
  };

  const files = [];
  let entryCount = 0;

  visit(dir, 0);

  return files;
};

const DEFAULT_ARTIFACT_TOTAL_BYTES = 256 * 1024 * 1024;

const resolveArtifactRoot = (requestedBase) => {
  let requestedStat;

  try {
    requestedStat = fs.lstatSync(requestedBase);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }

    throw error;
  }

  if (requestedStat.isSymbolicLink()) {
    throw new Error("artifacts path must not be a symbolic link");
  }

  if (!requestedStat.isDirectory()) {
    throw new Error("artifacts path must be a directory");
  }

  return fs.realpathSync(requestedBase);
};

export const listArtifacts = function listArtifacts(
  dir,
  {
    cwd = process.cwd(),
    maxDepth = DEFAULT_WALK_LIMITS.maxDepth,
    maxEntries = DEFAULT_WALK_LIMITS.maxEntries,
    maxFiles = DEFAULT_WALK_LIMITS.maxFiles,
    maxTotalBytes = DEFAULT_ARTIFACT_TOTAL_BYTES,
  } = {},
) {
  const base = resolveArtifactRoot(path.resolve(cwd, dir));

  if (base === null) {
    return [];
  }

  const totalByteLimit = positiveLimit(maxTotalBytes, "maxTotalBytes");
  let totalBytes = 0;

  return walkFiles(base, () => true, { maxDepth, maxEntries, maxFiles }).map((file) => {
    const realFile = fs.realpathSync(file);
    const relative = path.relative(base, realFile);

    if (relative === ".." || relative.startsWith(`..${path.sep}`)) {
      throw new Error("artifact escapes the artifacts directory");
    }

    const stat = fs.statSync(realFile);

    if (!stat.isFile()) {
      throw new Error("artifact must be a regular file");
    }

    totalBytes += stat.size;

    if (totalBytes > totalByteLimit) {
      throw new Error(`artifacts exceed maximum aggregate size ${totalByteLimit}`);
    }

    return {
      file: realFile,
      rel: relative.replaceAll("\\", "/"),
    };
  });
};

const globToRegExp = function globToRegExp(glob) {
  const escaped = glob
    .replaceAll(/[.+^${}()|[\]\\]/gu, "\\$&")
    .replaceAll("*", ".*")
    .replaceAll("?", ".");

  return new RegExp(`^${escaped}$`, "u");
};

export const matchingArtifacts = function matchingArtifacts(artifacts, glob) {
  const re = globToRegExp(glob);

  return artifacts.filter(
    (artifact) => re.test(artifact.rel) || re.test(path.basename(artifact.rel)),
  );
};

const pathWithin = function pathWithin(candidate, parent) {
  const relative = path.relative(parent, candidate);

  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`));
};

export const validateFixture = function validateFixture(relative, { root, caseFile, errors }) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/u).includes("..")) {
    errors.push(
      `${path.relative(root, caseFile)}: fixture must be repository-relative: ${relative}`,
    );

    return;
  }

  const candidate = path.resolve(root, relative);

  if (!pathWithin(candidate, root)) {
    errors.push(`${path.relative(root, caseFile)}: fixture escapes repository: ${relative}`);

    return;
  }

  let current = root;

  try {
    for (const part of path.relative(root, candidate).split(path.sep)) {
      current = path.join(current, part);

      if (fs.lstatSync(current).isSymbolicLink()) {
        errors.push(`${path.relative(root, caseFile)}: fixture contains a symlink: ${relative}`);

        return;
      }
    }

    if (!fs.statSync(candidate).isFile()) {
      errors.push(`${path.relative(root, caseFile)}: fixture is not a regular file: ${relative}`);
    }
  } catch {
    errors.push(`${path.relative(root, caseFile)}: fixture does not exist: ${relative}`);
  }
};
