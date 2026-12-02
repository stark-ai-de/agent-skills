import { atomicWrite } from "./file-operations.js";
import { runProcess } from "./native-operation.js";
import { receipt } from "./receipt.js";
import { digest, readOptional } from "./edits.js";
import type {
  PreparedInstallation,
  ProcessOperation,
  WriteFileOperation,
} from "./operation-types.js";

export interface AppliedOperations {
  files: WriteFileOperation[];
  processes: ProcessOperation[];
  paths: string[];
}

const executeNative = async (
  prepared: PreparedInstallation,
  applied: AppliedOperations,
  operation: ProcessOperation,
) => {
  try {
    await runProcess(operation);
  } catch (error) {
    if (prepared.request.workflow !== "uninstall") {
      throw error;
    }

    prepared.publicPlan.conflicts.push({
      code: "native-removal-required",
      target: operation.executable,
      message: `Owned files were cleaned, but the native package remains: ${error instanceof Error ? error.message : String(error)}`,
    });

    return receipt(prepared, "partial", applied.paths);
  }

  applied.processes.push(operation);
};

// The iterator advances only after the previous host mutation has settled.
export const executeOperations = (prepared: PreparedInstallation, applied: AppliedOperations) => {
  const iterator = prepared.execution.values();

  const next = async (): Promise<ReturnType<typeof receipt> | undefined> => {
    const item = iterator.next();

    if (item.done) {
      return;
    }

    const operation = item.value;

    if (operation.kind === "process") {
      const partial = await executeNative(prepared, applied, operation);

      if (partial) {
        return partial;
      }
    } else {
      await atomicWrite(operation.path, operation.after);
      applied.files.push(operation);
      applied.paths.push(operation.path);
    }

    return next();
  };

  return next();
};

const restore = async (file: WriteFileOperation) => {
  if (digest(await readOptional(file.path)) === digest(file.after)) {
    await atomicWrite(file.path, file.before);
  }
};

const undoNative = async (operation: ProcessOperation) => {
  try {
    await runProcess(operation, true);
  } catch {
    /* The retained journal identifies any native residue. */
  }
};

const undoInReverse = async <T>(
  remaining: T[],
  undo: (item: T) => Promise<void>,
): Promise<void> => {
  const operation = remaining.pop();

  if (operation === undefined) {
    return;
  }

  await undo(operation);

  return undoInReverse(remaining, undo);
};

export const compensate = async (applied: AppliedOperations) => {
  await undoInReverse(applied.files, restore);
  await undoInReverse(applied.processes, undoNative);
};
