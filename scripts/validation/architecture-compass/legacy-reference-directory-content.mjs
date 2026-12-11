import fs from "node:fs";

import { closeTraversalBracket } from "./legacy-reference-directory-bracket.mjs";
import { inspectPayloadEntries } from "./legacy-reference-directory-entries.mjs";
import { directoryEntrySignature } from "./legacy-reference-traversal-witness.mjs";

const readDirectoryEntries = function readDirectoryEntries(context) {
  try {
    return fs
      .readdirSync(".", { withFileTypes: true })
      .toSorted((left, right) => left.name.localeCompare(right.name, "en"));
  } catch (error) {
    context.errors.push(
      `${context.rel}: unable to enumerate the cwd-anchored directory: ${error.message}`,
    );

    return null;
  }
};

export const inspectAnchoredContents = function inspectAnchoredContents(context) {
  const { initial, anchoredStat, readOptions, resolvedDirectory, rel } = context;
  const witness = { identities: initial.identities, stat: anchoredStat };
  readOptions.readPhaseHook?.({
    file: resolvedDirectory,
    phase: "after-directory-open",
    relativePath: rel,
  });
  const entries = readDirectoryEntries(context);

  if (!entries) {
    return { stable: false, completedStat: undefined, witness: null };
  }

  readOptions.readPhaseHook?.({
    entries,
    file: resolvedDirectory,
    phase: "after-directory-read",
    relativePath: rel,
  });
  readOptions.readPhaseHook?.({
    entries,
    file: resolvedDirectory,
    phase: "after-directory-return",
    relativePath: rel,
  });
  const initialEntrySignature = directoryEntrySignature(entries);
  const entriesStable = inspectPayloadEntries(entries, { ...context, witness });
  readOptions.readPhaseHook?.({
    file: resolvedDirectory,
    phase: "after-directory-children",
    relativePath: rel,
  });
  const bracket = closeTraversalBracket({ ...context, initialEntrySignature });

  return { ...bracket, stable: entriesStable && bracket.stable };
};
