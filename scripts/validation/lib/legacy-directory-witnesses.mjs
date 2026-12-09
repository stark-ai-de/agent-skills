import fs from "node:fs";
import path from "node:path";

import {
  captureDirectory,
  inspectDirectoryNames,
  matchesDirectorySnapshot,
} from "./legacy-directory-snapshot.mjs";
import { compareNames, entryKind } from "./legacy-file-identity.mjs";
import { readRegularFile } from "./legacy-file-read.mjs";
import { inspectSymlinkFree } from "./legacy-path-inspection.mjs";
import { resolveInside, toPosix } from "./legacy-paths.mjs";

const sealDirectoryWitness = (watch, witness, invokeHook) => {
  const { root, errors, rootStat, onPhase } = watch;
  const { relativePath } = witness;

  if (invokeHook) {
    onPhase?.({
      file: resolveInside(root, relativePath),
      phase: "before-directory-final-seal",
      relativePath,
    });
  }

  const first = inspectSymlinkFree(root, relativePath, errors, { validationRootStat: rootStat });

  if (!first) {
    return;
  }

  const current = captureDirectory(
    {
      root,
      errors,
      rootStat,
      relativePath,
      inspectError: `${relativePath}: unable to seal runtime directory entries`,
    },
    first,
  );

  if (current && !matchesDirectorySnapshot(witness, witness.names, current)) {
    errors.push(`${relativePath}: runtime directory entries changed after traversal`);
  }
};

export const sealDirectoryWitnesses = (
  root,
  witnesses,
  errors,
  { testOnlyReadPhaseHook, validationRootStat, invokeHook = true },
) => {
  const ordered = [...witnesses].toSorted((left, right) =>
    compareNames(left.relativePath, right.relativePath),
  );

  const watch = { root, errors, rootStat: validationRootStat, onPhase: testOnlyReadPhaseHook };

  for (const witness of ordered) {
    sealDirectoryWitness(watch, witness, invokeHook);
  }

  for (const witness of ordered.toReversed()) {
    sealDirectoryWitness(watch, witness, false);
  }
};

const traversalStat = (absolute, display, errors) => {
  try {
    return fs.lstatSync(absolute, { bigint: true });
  } catch (error) {
    errors.push(`${display}: runtime payload entry changed during traversal: ${error.message}`);

    return null;
  }
};

const visitRuntimeEntry = (relative, watch, walk) => {
  const display = toPosix(relative);
  const stat = traversalStat(path.join(watch.resolvedRoot, relative), display, watch.errors);

  if (!stat) {
    return;
  }

  if (stat.isSymbolicLink()) {
    watch.errors.push(
      `${display}: runtime payload entries and path components must be symlink-free`,
    );

    return;
  }

  if (stat.isDirectory()) {
    walk(relative);

    return;
  }

  if (stat.isFile()) {
    const buffer = readRegularFile(watch.root, display, watch.errors, watch.readOptions);

    if (buffer) {
      watch.files.push({ buffer, relative: display });
    }

    return;
  }

  watch.errors.push(
    `${display}: runtime payload must contain only regular files and directories; found ${entryKind(stat)}`,
  );
};

const runtimeDirectoryNames = (file, display, errors) => {
  try {
    return inspectDirectoryNames(file);
  } catch (error) {
    errors.push(`${display}: unable to enumerate runtime payload directory: ${error.message}`);

    return null;
  }
};

const witnessRuntimeDirectory = (relative, watch, before, names) => {
  const { root, errors, rootStat } = watch;
  const display = toPosix(relative);
  const error = `${display}: runtime payload directory changed during traversal`;

  const current = captureDirectory({
    root,
    errors,
    rootStat,
    relativePath: relative,
    inspectError: error,
  });

  if (!current) {
    return;
  }

  if (!matchesDirectorySnapshot(before, names, current)) {
    errors.push(error);

    return;
  }

  watch.directoryWitnesses.push({
    identities: current.final.identities,
    names: current.names.at(-1),
    relativePath: display,
    stat: current.final.stat,
  });
};

const runtimeDirectoryWalker = (watch) => {
  const { root, errors, rootStat } = watch;

  const walk = (relative) => {
    const before = inspectSymlinkFree(root, relative, errors, { validationRootStat: rootStat });

    if (!before) {
      return;
    }

    const display = toPosix(relative);

    if (!before.stat.isDirectory()) {
      errors.push(
        `${display}: runtime payload entry must be a directory; found ${entryKind(before.stat)}`,
      );

      return;
    }

    const names = runtimeDirectoryNames(before.file, display, errors);

    if (!names) {
      return;
    }

    for (const name of names) {
      visitRuntimeEntry(path.join(relative, name), watch, walk);
    }

    witnessRuntimeDirectory(relative, watch, before, names);
  };

  return walk;
};

export const walkRuntimeFiles = (
  root,
  runtimeDirectory,
  errors,
  { directoryWitnesses, readWitnesses, testOnlyReadPhaseHook, validationRootStat },
) => {
  const runtime = inspectSymlinkFree(root, runtimeDirectory, errors, { validationRootStat });

  if (!runtime) {
    return [];
  }

  if (!runtime.stat.isDirectory()) {
    errors.push(`${runtimeDirectory}: runtime payload root must be a directory`);

    return [];
  }

  const files = [];

  const walk = runtimeDirectoryWalker({
    root,
    rootStat: validationRootStat,
    errors,
    directoryWitnesses,
    resolvedRoot: path.resolve(root),
    files,
    readOptions: {
      purpose: "runtime payload entry",
      readWitnesses,
      testOnlyReadPhaseHook,
      validationRootStat,
    },
  });

  walk(runtime.normalized);

  return files;
};
