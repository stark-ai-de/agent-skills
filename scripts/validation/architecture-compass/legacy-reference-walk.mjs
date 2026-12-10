import path from "node:path";

import { toPosix } from "../lib/legacy-paths.mjs";
import { inspectAnchoredContents } from "./legacy-reference-directory-content.mjs";
import {
  captureTraversalReturn,
  inspectInitialDirectory,
  openTraversalAnchor,
  restoreTraversalParent,
  verifyFinalDirectory,
} from "./legacy-reference-directory-paths.mjs";
import { readRegularFile } from "./legacy-reference-input.mjs";

const inspectTraversal = function inspectTraversal(context, state) {
  const { directoryContext, initial, readOptions, root } = context;
  openTraversalAnchor({ ...directoryContext, initial }, state);

  if (!state.stable) {
    return;
  }

  const contents = inspectAnchoredContents({
    ...directoryContext,
    ...state,
    initial,
    readOptions,
    readRegularFile,
    root,
    walkFiles,
  });

  state.completedStat = contents.completedStat;
  state.witness = contents.witness;

  if (!contents.stable) {
    state.stable = false;
  }
};

const traverseWithRestoration = function traverseWithRestoration(context, state) {
  const { directoryContext, previous } = context;

  try {
    inspectTraversal(context, state);
  } finally {
    if (
      !restoreTraversalParent({
        entered: state.entered,
        anchoredParent: directoryContext.anchoredParent,
        previousDirectory: previous.directory,
        previousDirectoryStat: previous.stat,
        errors: directoryContext.errors,
        rel: directoryContext.rel,
      })
    ) {
      state.stable = false;
    }
  }
};

export const walkFiles = function walkFiles(root, directory, errors, options) {
  const { readOptions, anchoredEntryName = null, anchoredParent = null } = options;
  const resolvedRoot = path.resolve(root);
  const resolvedDirectory = path.resolve(directory);
  const rel = toPosix(path.relative(resolvedRoot, resolvedDirectory));

  const directoryContext = {
    anchoredEntryName,
    anchoredParent,
    errors,
    rel,
    resolvedRoot,
    resolvedDirectory,
  };

  const initial = inspectInitialDirectory(directoryContext);

  if (!initial) {
    return { records: [], stable: false };
  }

  readOptions.readPhaseHook?.({
    file: resolvedDirectory,
    phase: "before-directory-open",
    relativePath: rel,
  });
  const previous = captureTraversalReturn(rel, errors);

  if (!previous) {
    return { records: [], stable: false };
  }

  const state = {
    anchoredStat: undefined,
    completedStat: undefined,
    stable: true,
    records: [],
    childWitnesses: [],
    directRecords: [],
    witness: null,
    entered: false,
  };

  traverseWithRestoration({ directoryContext, initial, readOptions, root, previous }, state);

  if (!verifyFinalDirectory(initial, state.completedStat, directoryContext)) {
    state.stable = false;
  }

  return {
    records: state.records,
    stable: state.stable,
    witness: state.stable ? state.witness : null,
  };
};
