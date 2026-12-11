import fs from "node:fs";
import path from "node:path";
import { auditFailure } from "./audit-errors.mjs";
import { isWithin, relativeAssetPath } from "./audit-paths.mjs";

const validatePathType = function validatePathType(stat, isLast, label) {
  if (!isLast && !stat.isDirectory()) {
    throw auditFailure(
      `${label} crosses a non-directory path component`,
      "NON_DIRECTORY_COMPONENT",
    );
  }

  if (isLast && !stat.isFile()) {
    throw auditFailure(`${label} must resolve to a regular file`, "NOT_REGULAR_FILE");
  }
};

const resolveSymlink = function resolveSymlink(next, isLast, { rootRealPath, label }) {
  let target;

  try {
    target = fs.realpathSync(next);
  } catch {
    throw auditFailure(`${label} contains a dangling symlink`, "DANGLING_SYMLINK");
  }

  if (!isWithin(rootRealPath, target)) {
    throw auditFailure(`${label} escapes the repository root through a symlink`, "SYMLINK_ESCAPE");
  }

  validatePathType(fs.statSync(target), isLast, label);

  return target;
};

const missingPath = function missingPath(next, remaining, { rootRealPath, relative, label }) {
  const unresolved = path.resolve(next, ...remaining);

  if (!isWithin(rootRealPath, unresolved)) {
    throw auditFailure(`${label} escapes the repository root`, "ROOT_ESCAPE");
  }

  return {
    relative,
    path: unresolved,
    rootRelative: path.relative(rootRealPath, unresolved).replaceAll("\\", "/"),
    exists: false,
  };
};

const resolveStep = function resolveStep(current, component, step, context) {
  const { rootRealPath, label } = context;

  if (component === "..") {
    const parent = path.dirname(current);

    if (!isWithin(rootRealPath, parent)) {
      throw auditFailure(`${label} escapes the repository root`, "ROOT_ESCAPE");
    }

    return { current: parent };
  }

  const next = path.join(current, component);
  let stat;

  try {
    stat = fs.lstatSync(next);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    return { result: missingPath(next, step.components.slice(step.index + 1), context) };
  }

  if (stat.isSymbolicLink()) {
    return { current: resolveSymlink(next, step.isLast, context) };
  }

  validatePathType(stat, step.isLast, label);

  return { current: next };
};

export const resolveWithinRoot = function resolveWithinRoot(
  rootRealPath,
  baseDirectory,
  value,
  label,
) {
  const relative = relativeAssetPath(value, label);
  const components = relative.split("/").filter((component) => component && component !== ".");
  const context = { rootRealPath, relative, label };
  let current = baseDirectory;

  if (!isWithin(rootRealPath, current)) {
    throw auditFailure(`${label} base escapes the repository root`, "ROOT_ESCAPE");
  }

  for (let index = 0; index < components.length; index += 1) {
    const step = { isLast: index === components.length - 1, components, index };
    const resolved = resolveStep(current, components[index], step, context);

    if (resolved.result) {
      return resolved.result;
    }

    ({ current } = resolved);
  }

  if (!fs.statSync(current).isFile()) {
    throw auditFailure(`${label} must resolve to a regular file`, "NOT_REGULAR_FILE");
  }

  return {
    relative,
    path: current,
    rootRelative: path.relative(rootRealPath, current).replaceAll("\\", "/"),
    exists: true,
  };
};
