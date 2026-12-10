import { piSettingsPath } from "../hosts/pi-packages.js";
import { writableDestination } from "./writable-destination.js";
import { atomicWrite, fileDestination, insideProfile } from "./file-operations.js";
import { digest, readOptional } from "./edits.js";
import type { Conflict } from "./plan-types.js";
import type {
  PreparedInstallation,
  PreparedOperation,
  WriteFileOperation,
} from "./operation-types.js";

export const checkDestination = async (
  file: string,
  root: string,
): Promise<Conflict | undefined> => {
  if (!(await insideProfile(file, root))) {
    return {
      code: "path-outside-profile",
      target: file,
      message: "A planned path resolves outside the selected profile.",
    };
  }

  if (!(await writableDestination(await fileDestination(file)))) {
    return {
      code: "read-only-target",
      target: file,
      message: "The planned file or its containing directory does not permit writes.",
    };
  }

  return undefined;
};

const checkFile = async (
  operation: PreparedOperation,
  root: string,
): Promise<Conflict | undefined> => {
  const file = operation.kind === "process" ? piSettingsPath(operation.cwd) : operation.path;
  const conflict = await checkDestination(file, root);

  if (conflict || operation.kind === "process") {
    return conflict;
  }

  if (digest(await readOptional(operation.path)) !== digest(operation.before)) {
    return {
      code: "stale-plan",
      target: operation.path,
      message: "The target changed after planning.",
    };
  }

  return undefined;
};

export const checkFiles = async (prepared: PreparedInstallation): Promise<Conflict | undefined> => {
  const results = await Promise.all(
    prepared.execution.map(
      async (operation) => await checkFile(operation, prepared.publicPlan.target.configRoot),
    ),
  );

  return results.find(Boolean);
};

export const writePlannedFile = async (
  operation: WriteFileOperation,
  prepared: PreparedInstallation,
): Promise<WriteFileOperation> => {
  const resolved = { ...operation, path: await fileDestination(operation.path) };
  const conflict = await checkFile(resolved, prepared.publicPlan.target.configRoot);

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);
    throw new Error(conflict.message);
  }

  await atomicWrite(resolved.path, resolved.after);

  return resolved;
};
