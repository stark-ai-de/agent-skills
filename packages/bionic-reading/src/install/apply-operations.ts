import { writePlannedFile } from "./preconditions.js";
import { atomicWrite } from "./file-operations.js";
import { runProcess } from "./native-operation.js";
import { removalActions, retainPiDeclaration } from "./pi-removal.js";
import { recoveryActions } from "./recovery-diagnosis.js";
import type { OperationReceipt } from "./state-types.js";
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

const executableMissing = (error: Error) => "code" in error && error.code === "ENOENT";

const executeNative = async (
  prepared: PreparedInstallation,
  applied: AppliedOperations,
  operation: ProcessOperation,
): Promise<Awaited<ReturnType<typeof receipt>> | undefined> => {
  try {
    await runProcess(operation, applied.paths);
  } catch (error) {
    if (prepared.request.workflow !== "uninstall") {
      throw error;
    }

    const failure = error instanceof Error ? error : new Error(String(error));
    const missing = executableMissing(failure);
    const source = operation.beforeSource ?? "";

    prepared.publicPlan.conflicts.push({
      code: missing ? "pi-unavailable" : "native-removal-required",
      target: operation.cwd,
      message: `Pi did not confirm removal of ${source}. ${failure.message}`,
    });

    let nextActions: string[];

    if (missing) {
      const record = await retainPiDeclaration(prepared.request.target, source);
      applied.files.push(record);
      applied.paths.push(record.path);
      nextActions = removalActions(operation.cwd, source);
    } else {
      nextActions = await recoveryActions(prepared.request.target);
    }

    const result = await receipt(prepared, "partial", applied.paths);

    return { ...result, nextActions };
  }

  applied.processes.push(operation);

  return undefined;
};

// The iterator advances only after the previous host mutation has settled.
export const executeOperations = async (
  prepared: PreparedInstallation,
  applied: AppliedOperations,
): Promise<OperationReceipt | undefined> => {
  const iterator = prepared.execution.values();

  const next = async (): Promise<Awaited<ReturnType<typeof receipt>> | undefined> => {
    const item = iterator.next();

    if (item.done === true) {
      return undefined;
    }

    const operation = item.value;

    if (operation.kind === "process") {
      const partial = await executeNative(prepared, applied, operation);

      if (partial) {
        return partial;
      }
    } else {
      const written = await writePlannedFile(operation, prepared);
      applied.files.push(written);
      applied.paths.push(written.path);
    }

    return await next();
  };

  return await next();
};

const restore = async (file: WriteFileOperation) => {
  if (digest(await readOptional(file.path)) === digest(file.after)) {
    await atomicWrite(file.path, file.before);
  }
};

const undoNative = async (operation: ProcessOperation, paths: string[]) => {
  try {
    await runProcess(operation, paths, true);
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

  await undoInReverse(remaining, undo);
};

export const compensate = async (applied: AppliedOperations): Promise<void> => {
  await undoInReverse(applied.files, restore);
  await undoInReverse(applied.processes, async (operation) => {
    await undoNative(operation, applied.paths);
  });
};
