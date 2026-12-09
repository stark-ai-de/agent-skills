import fs from "node:fs";

import { sameNode as sameFileObservation } from "../lib/legacy-file-identity.mjs";
import {
  directoryEntrySignature,
  revalidateTraversalWitness,
} from "./legacy-reference-traversal-witness.mjs";

const inspectCompletedEntries = function inspectCompletedEntries(entries, context, state) {
  const { initialEntrySignature, errors, rel, anchoredStat } = context;

  if (JSON.stringify(initialEntrySignature) !== JSON.stringify(directoryEntrySignature(entries))) {
    errors.push(`${rel}: directory entry set changed during cwd-anchored traversal`);
    state.stable = false;
  }

  state.completedStat = fs.statSync(".", { bigint: true });

  if (!sameFileObservation(anchoredStat, state.completedStat)) {
    errors.push(`${rel}: directory identity changed during cwd-anchored traversal`);
    state.stable = false;
  }
};

const verifyWitness = function verifyWitness(witness, errors) {
  const forwardStable = revalidateTraversalWitness(witness, errors, "forward");
  const reverseStable = revalidateTraversalWitness(witness, errors, "reverse");

  return forwardStable && reverseStable;
};

export const closeTraversalBracket = function closeTraversalBracket(context) {
  const {
    errors,
    rel,
    anchoredEntryName,
    childWitnesses,
    directRecords,
    initial,
    readOptions,
    resolvedRoot,
  } = context;

  const state = { completedStat: undefined, witness: null, stable: true };

  try {
    const entries = fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name, "en"));

    inspectCompletedEntries(entries, context, state);
    state.witness = {
      children: childWitnesses,
      directoryStat: state.completedStat,
      entryName: anchoredEntryName,
      entrySignature: directoryEntrySignature(entries),
      files: directRecords,
      identities: initial.identities,
      readPhaseHook: readOptions.readPhaseHook,
      relativePath: rel,
      root: resolvedRoot,
    };

    if (!verifyWitness(state.witness, errors)) {
      state.stable = false;
    }
  } catch (error) {
    errors.push(`${rel}: unable to close cwd-anchored traversal bracket: ${error.message}`);
    state.stable = false;
  }

  return state;
};
