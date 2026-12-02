import { spawn } from "node:child_process";
import { once } from "node:events";
import type { ProcessOperation } from "./operation-types.js";

export const runProcess = async (operation: ProcessOperation, compensate = false) => {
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
};
