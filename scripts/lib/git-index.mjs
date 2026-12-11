import { assertSafeGitPath, decodeNulPaths, git, toPosix } from "./git-index-command.mjs";
import path from "node:path";

const indexCache = new Map();

const prefixMatches = function prefixMatches(relative, prefix) {
  if (!prefix || prefix === ".") {
    return true;
  }

  const posixPrefix = toPosix(prefix);

  return relative === posixPrefix || relative.startsWith(`${posixPrefix}/`);
};

const comparePosixPaths = function comparePosixPaths(left, right) {
  return Buffer.from(left).compare(Buffer.from(right));
};

const loadGitIndex = function loadGitIndex(root) {
  const resolved = path.resolve(root);

  if (indexCache.has(resolved)) {
    return indexCache.get(resolved);
  }

  const stdout = git(resolved, ["ls-files", "-z", "--stage"]);
  const files = new Map();

  for (const record of stdout.split("\0")) {
    if (!record) {
      continue;
    }

    const tab = record.indexOf("\t");

    if (tab === -1) {
      continue;
    }

    const [mode] = record.slice(0, tab).split(" ");
    const relative = assertSafeGitPath(record.slice(tab + 1));
    files.set(relative, mode);
  }

  indexCache.set(resolved, files);

  return files;
};

export const listTrackedBlobs = function listTrackedBlobs(gitRoot, prefix = "") {
  const index = loadGitIndex(gitRoot);
  const posixPrefix = prefix ? toPosix(prefix) : "";
  const blobs = [];

  for (const [relative, mode] of index) {
    if (posixPrefix && !prefixMatches(relative, posixPrefix)) {
      continue;
    }

    blobs.push({ path: relative, mode: normalizeBlobMode(mode, relative) });
  }

  blobs.sort((left, right) => comparePosixPaths(left.path, right.path));

  return blobs;
};

export const listUntrackedAndIgnored = function listUntrackedAndIgnored(gitRoot, prefixes) {
  const resolved = path.resolve(gitRoot);
  const pathArgs = prefixes.length > 0 ? ["--", ...prefixes.map((prefix) => toPosix(prefix))] : [];

  const untracked = decodeNulPaths(
    git(resolved, ["ls-files", "-z", "--others", "--exclude-standard", ...pathArgs]),
  );

  const ignored = decodeNulPaths(
    git(resolved, ["ls-files", "-z", "--others", "--ignored", "--exclude-standard", ...pathArgs]),
  );

  return [...new Set([...untracked, ...ignored])].toSorted(comparePosixPaths);
};

export const assertNoUntrackedReleaseInputs = function assertNoUntrackedReleaseInputs(
  gitRoot,
  prefixes,
) {
  const extras = listUntrackedAndIgnored(gitRoot, prefixes);

  if (extras.length === 0) {
    return;
  }

  throw new Error(
    `[SEC-001] untracked or ignored release inputs are not allowed:\n${extras
      .map((relative) => `- ${relative}`)
      .join("\n")}`,
  );
};

const normalizeBlobMode = (blobMode, relativePosix) => {
  if (blobMode === "100755") {
    return 0o755;
  }

  if (blobMode === "100644") {
    return 0o644;
  }

  if (blobMode === "120000" || blobMode === "160000") {
    throw new Error(`[REP-001] unsupported git entry type ${blobMode} for ${relativePosix}`);
  }

  if (blobMode) {
    throw new Error(`[REP-001] unsupported git blob mode ${blobMode} for ${relativePosix}`);
  }

  throw new Error(`[REP-001] ${relativePosix} is not a git-tracked blob`);
};

export const normalizedGitFileMode = (gitRoot, relativePosix) =>
  normalizeBlobMode(loadGitIndex(gitRoot).get(toPosix(relativePosix)), relativePosix);
