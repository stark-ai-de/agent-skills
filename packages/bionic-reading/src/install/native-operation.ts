import { selectedPiSource } from "../hosts/pi-packages.js";
import { spawn } from "node:child_process";
import { once } from "node:events";
import type { ProcessOperation } from "./operation-types.js";

const requireSource = async (directory: string, expected: string | null, message: string) => {
  if ((await selectedPiSource(directory)) !== expected) {
    throw new Error(message);
  }
};

export const runProcess = async (operation: ProcessOperation, compensate = false) => {
  const before = compensate ? operation.afterSource : operation.beforeSource;
  const after = compensate ? operation.beforeSource : operation.afterSource;
  await requireSource(operation.cwd, before, "Pi package selection changed before the operation.");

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

  const [code] = await once(child, "exit");

  if (code !== 0) {
    throw new Error(`${operation.executable} exited ${code ?? "unknown"}`);
  }

  await requireSource(operation.cwd, after, "Pi did not persist the expected package declaration.");
};
