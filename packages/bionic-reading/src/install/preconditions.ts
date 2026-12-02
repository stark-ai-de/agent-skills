import { writableDestination } from "./writable-destination.js";
import { atomicWrite, fileDestination, insideProfile } from "./file-operations.js";
import { digest, readOptional } from "./edits.js";
import type { PreparedInstallation, WriteFileOperation } from "./operation-types.js";

const checkFile = async (operation: WriteFileOperation, root: string) => {
  if (!(await insideProfile(operation.path, root))) {
    return {
      code: "path-outside-profile",
      target: operation.path,
      message: "A planned path resolves outside the selected profile.",
    };
  }

  if (!(await writableDestination(await fileDestination(operation.path)))) {
    return {
      code: "read-only-target",
      target: operation.path,
      message: "The planned file or its containing directory does not permit writes.",
    };
  }

  if (digest(await readOptional(operation.path)) !== digest(operation.before)) {
    return {
      code: "stale-plan",
      target: operation.path,
      message: "The target changed after planning.",
    };
  }
};

export const checkFiles = async (prepared: PreparedInstallation) => {
  const files = prepared.execution.filter((operation) => operation.kind === "write-file");

  const results = await Promise.all(
    files.map((file) => checkFile(file, prepared.publicPlan.target.configRoot)),
  );

  return results.find(Boolean);
};

export const writePlannedFile = async (
  operation: WriteFileOperation,
  prepared: PreparedInstallation,
) => {
  const resolved = { ...operation, path: await fileDestination(operation.path) };
  const conflict = await checkFile(resolved, prepared.publicPlan.target.configRoot);

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);
    throw new Error(conflict.message);
  }

  await atomicWrite(resolved.path, resolved.after);

  return resolved;
};
