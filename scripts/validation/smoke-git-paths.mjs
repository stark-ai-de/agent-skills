import path from "node:path";
import { TextDecoder } from "node:util";

const EXCLUDED_ROOTS = new Set([
  ".agents",
  ".claude",
  ".codegraph",
  ".git",
  ".worktrees",
  "skills-lock.json",
]);

const EXCLUDED_DIRECTORY_SEGMENTS = new Set([
  ".astro",
  ".next",
  ".pi",
  ".turbo",
  "build",
  "coverage",
  "dist",
  "adapters",
  "node_modules",
  "temp",
  "tmp",
]);

const STRICT_UTF8_DECODER = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

const isPathString = function isPathString(value) {
  return Object.getPrototypeOf(value ?? false) === String.prototype && value === String(value);
};

const isUnsafePath = function isUnsafePath(candidatePath) {
  return (
    !isPathString(candidatePath) ||
    !candidatePath ||
    candidatePath.includes("\0") ||
    candidatePath.includes("\\") ||
    path.posix.isAbsolute(candidatePath)
  );
};

export const normalizedCandidatePath = function normalizedCandidatePath(candidatePath) {
  if (isUnsafePath(candidatePath)) {
    throw new Error(`Git returned an unsafe candidate path: ${JSON.stringify(candidatePath)}.`);
  }

  const normalized = path.posix.normalize(candidatePath);

  if (
    normalized !== candidatePath ||
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    throw new Error(`Git returned an unsafe candidate path: ${JSON.stringify(candidatePath)}.`);
  }

  return normalized;
};

const decodeGitCandidatePath = function decodeGitCandidatePath(candidateBytes) {
  let candidatePath;

  try {
    candidatePath = STRICT_UTF8_DECODER.decode(candidateBytes);
  } catch {
    throw new Error("Git returned a candidate path that is not valid UTF-8.");
  }

  if (!Buffer.from(candidatePath, "utf-8").equals(candidateBytes)) {
    throw new Error("Git returned a candidate path that is not valid UTF-8.");
  }

  return candidatePath;
};

export const decodeGitCandidateOutput = function decodeGitCandidateOutput(output) {
  const candidatePaths = [];
  let start = 0;

  while (start < output.length) {
    const end = output.indexOf(0, start);

    if (end === -1) {
      throw new Error("Git returned a candidate path stream without NUL termination.");
    }

    if (end === start) {
      throw new Error("Git returned an empty candidate path.");
    }

    candidatePaths.push(decodeGitCandidatePath(output.subarray(start, end)));
    start = end + 1;
  }

  return candidatePaths;
};

export const decodeGitReportedPath = function decodeGitReportedPath(output, label) {
  if (output.length === 0 || output.at(-1) !== 0x0a) {
    throw new Error(`${label} was not terminated by a line feed.`);
  }

  const pathBytes = output.subarray(0, -1);

  if (pathBytes.includes(0)) {
    throw new Error(`${label} contained a NUL byte.`);
  }

  let reportedPath;

  try {
    reportedPath = STRICT_UTF8_DECODER.decode(pathBytes);
  } catch {
    throw new Error(`${label} was not valid UTF-8.`);
  }

  if (!Buffer.from(reportedPath, "utf-8").equals(pathBytes)) {
    throw new Error(`${label} was not valid UTF-8.`);
  }

  if (!path.isAbsolute(reportedPath)) {
    throw new Error(`${label} was not absolute.`);
  }

  return reportedPath;
};

export const isExcludedCandidatePath = function isExcludedCandidatePath(candidatePath) {
  const parts = candidatePath.split("/");

  if (EXCLUDED_ROOTS.has(parts[0])) {
    return true;
  }

  if (parts[0] === "docs" && parts[1] === "specs" && parts[2] === "do-not-publish") {
    return true;
  }

  return parts.some((part) => EXCLUDED_DIRECTORY_SEGMENTS.has(part));
};
