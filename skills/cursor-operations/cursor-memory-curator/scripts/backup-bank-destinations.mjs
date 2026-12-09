import path from "node:path";
import { fail } from "./backup-cli-support.mjs";
import { isWithin } from "./backup-storage-boundary.mjs";

export const describeMemoryBanks = function describeMemoryBanks(
  inputs,
  { requireReadableFileOrDirectory, walk },
) {
  return [...new Set(inputs.map((item) => path.resolve(item)))].toSorted().map((input, index) => {
    const stat = requireReadableFileOrDirectory(input, "--memory-bank");

    if (stat.isFile()) {
      return {
        files: [input],
        index,
        input,
        kind: "file",
        ownerName: path.basename(path.dirname(input)),
      };
    }

    return {
      files: walk(input),
      index,
      input,
      kind: "directory",
      ownerName: path.basename(input),
    };
  });
};

const bankOwns = function bankOwns(descriptor, file) {
  return descriptor.kind === "file" ? descriptor.input === file : isWithin(descriptor.input, file);
};

const bankRelativePath = function bankRelativePath(descriptor, file) {
  return descriptor.kind === "file" ? path.basename(file) : path.relative(descriptor.input, file);
};

const sanitizeSegment = function sanitizeSegment(value) {
  return value.replaceAll(/[^a-zA-Z0-9._-]+/gu, "_").slice(0, 120) || "artifact";
};

export const backupDestination = function backupDestination(
  file,
  index,
  { exactMode, repo, bankDescriptors },
) {
  if (exactMode) {
    return path.join(
      "exact-includes",
      `${String(index + 1).padStart(3, "0")}-${sanitizeSegment(path.basename(file))}`,
    );
  }

  if (isWithin(repo, file)) {
    return path.relative(repo, file);
  }

  const [owner] = bankDescriptors
    .filter((descriptor) => bankOwns(descriptor, file))
    .toSorted((left, right) => right.input.length - left.input.length || left.index - right.index);

  if (!owner) {
    fail(`discovered Cursor context escaped its configured roots: ${file}`, 1);
  }

  return path.join(
    "external-memory-bank",
    `${String(owner.index + 1).padStart(3, "0")}-${sanitizeSegment(owner.ownerName)}`,
    bankRelativePath(owner, file),
  );
};
