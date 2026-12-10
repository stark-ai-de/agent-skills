import path from "node:path";

import { toPosix } from "../lib/legacy-paths.mjs";

const inspectDirectory = function inspectDirectory(entry, full, context) {
  const { root, errors, readOptions, witness, records, childWitnesses, walkFiles } = context;

  const child = walkFiles(root, full, errors, {
    readOptions,
    anchoredEntryName: entry.name,
    anchoredParent: witness,
  });

  records.push(...child.records);

  if (child.witness) {
    childWitnesses.push(child.witness);
  }

  return child.stable;
};

const inspectLeaf = function inspectLeaf(entry, full, context) {
  const { root, errors, readOptions, witness, records, directRecords, readRegularFile } = context;
  const rel = toPosix(path.relative(root, full));

  const snapshot = readRegularFile(root, full, errors, {
    ...readOptions,
    anchoredLeafName: entry.name,
    anchoredParent: witness,
    symlinkError: `${rel}: repo-only legacy-reference evidence custody cannot be verified through skill-payload symlinks`,
  });

  if (!snapshot) {
    return false;
  }

  const record = {
    buffer: snapshot.buffer,
    descriptor: snapshot.descriptor,
    file: full,
    identities: snapshot.identities,
    leafName: entry.name,
    stat: snapshot.stat,
  };

  if (Array.isArray(readOptions.retainedPayloadRecords)) {
    readOptions.retainedPayloadRecords.push(record);
  }

  directRecords.push(record);
  records.push(record);

  return true;
};

const inspectEntry = function inspectEntry(entry, context) {
  const full = path.join(context.resolvedDirectory, entry.name);

  if (entry.isDirectory()) {
    return inspectDirectory(entry, full, context);
  }

  if (entry.isFile() || entry.isSymbolicLink()) {
    return inspectLeaf(entry, full, context);
  }

  const rel = toPosix(path.relative(context.root, full));
  context.errors.push(`${rel}: unsupported special entry in skill-payload traversal`);

  return false;
};

export const inspectPayloadEntries = function inspectPayloadEntries(entries, context) {
  let stable = true;

  for (const entry of entries) {
    if (!inspectEntry(entry, context)) {
      stable = false;
    }
  }

  return stable;
};
