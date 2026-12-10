import { checkDestination } from "./preconditions.js";
import { fileDestination } from "./file-operations.js";
import { digest, readOptional } from "./edits.js";
import { piSettingsPath, selectedPiSource } from "../hosts/pi-packages.js";
import { spawn } from "node:child_process";
import { once } from "node:events";
import type { ProcessOperation } from "./operation-types.js";

const requireSource = async (directory: string, expected: string | null, message: string) => {
  if ((await selectedPiSource(directory)) !== expected) {
    throw new Error(message);
  }
};

const invoke = async (operation: ProcessOperation, compensate: boolean) => {
  const child = spawn(
    operation.executable,
    compensate ? operation.compensateArgs : operation.args,
    {
      cwd: operation.cwd,
      env: { ...process.env, PI_CODING_AGENT_DIR: operation.cwd },
      shell: false,
      windowsHide: true,
      stdio: "ignore",
    },
  );

  await once(child, "exit");
  const code = child.exitCode;

  if (code !== 0) {
    throw new Error(`${operation.executable} exited ${code ?? "unknown"}`);
  }
};

export const runProcess = async (
  operation: ProcessOperation,
  changedPaths: string[],
  compensate = false,
): Promise<void> => {
  const file = piSettingsPath(operation.cwd);
  const conflict = await checkDestination(file, operation.cwd);

  if (conflict) {
    throw new Error(conflict.message);
  }

  const before = compensate ? operation.afterSource : operation.beforeSource;
  const after = compensate ? operation.beforeSource : operation.afterSource;
  await requireSource(operation.cwd, before, "Pi package selection changed before the operation.");
  const destination = await fileDestination(file);
  const original = digest(await readOptional(destination));

  try {
    await invoke(operation, compensate);
  } finally {
    if (
      digest(await readOptional(destination)) !== original &&
      !changedPaths.includes(destination)
    ) {
      changedPaths.push(destination);
    }
  }

  await requireSource(operation.cwd, after, "Pi did not persist the expected package declaration.");
};
