import { spawn } from "node:child_process";
import { setTimeout as waitForTimeout } from "node:timers/promises";

const signalWindowsTree = function signalWindowsTree(child, signalName) {
  const args = ["/PID", String(child.pid), "/T"];

  if (signalName === "SIGKILL") {
    args.push("/F");
  }

  const terminator = spawn("taskkill", args, {
    stdio: "ignore",
    windowsHide: true,
  });

  terminator.once("error", () => {
    if (child.exitCode === null) {
      child.kill(signalName);
    }
  });
};

export const signalProcessTree = function signalProcessTree(child, signalName) {
  const { pid } = child;

  if (!Number.isInteger(pid) || pid <= 0) {
    return;
  }

  if (process.platform === "win32") {
    signalWindowsTree(child, signalName);

    return;
  }

  try {
    process.kill(-pid, signalName);
  } catch (error) {
    if (error?.code === "ESRCH") {
      return;
    }

    if (child.exitCode === null) {
      child.kill(signalName);
    }
  }
};

const processGroupAlive = function processGroupAlive(pid) {
  if (process.platform === "win32" || !Number.isInteger(pid) || pid <= 0) {
    return false;
  }

  try {
    process.kill(-pid, 0);

    return true;
  } catch (error) {
    return error?.code !== "ESRCH";
  }
};

const waitUntilExit = async function waitUntilExit(pid, deadline) {
  if (!processGroupAlive(pid) || Date.now() >= deadline) {
    return !processGroupAlive(pid);
  }

  await waitForTimeout(50);

  return waitUntilExit(pid, deadline);
};

const waitForProcessGroupExit = function waitForProcessGroupExit(pid, timeoutMs) {
  return waitUntilExit(pid, Date.now() + Math.max(0, timeoutMs));
};

const runTaskkill = async function runTaskkill(pid) {
  const { promise, resolve } = Promise.withResolvers();

  try {
    const terminator = spawn("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
      windowsHide: true,
    });

    terminator.once("error", resolve);
    terminator.once("close", resolve);
  } catch {
    resolve();
  }

  await promise;
};

export const reapRemainingProcessTree = async function reapRemainingProcessTree(
  child,
  graceMs,
  terminationAlreadyRequested,
) {
  const { pid } = child;

  if (!Number.isInteger(pid) || pid <= 0) {
    return;
  }

  if (process.platform === "win32") {
    await runTaskkill(pid);

    return;
  }

  if (!processGroupAlive(pid)) {
    return;
  }

  if (!terminationAlreadyRequested) {
    signalProcessTree(child, "SIGTERM");
  }

  if (!(await waitForProcessGroupExit(pid, graceMs))) {
    signalProcessTree(child, "SIGKILL");
    await waitForProcessGroupExit(pid, Math.min(1000, Math.max(250, graceMs)));
  }
};
