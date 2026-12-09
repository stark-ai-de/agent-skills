import path from "node:path";
import fs from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import { requestJson } from "./gateway-fixture-http.mjs";

const checkGateway = async (port, child, attempts, lastError = null) => {
  if (attempts === 0) {
    throw new Error(`gateway did not become ready: ${lastError?.message || "timeout"}`);
  }

  if (child.exitCode !== null) {
    throw new Error(`gateway exited before readiness with code ${child.exitCode}`);
  }

  let error = lastError;

  try {
    const health = await requestJson(port, "GET", "/healthz");

    if (health.status === 200) {
      return;
    }
  } catch (error_) {
    error = error_;
  }

  await sleep(100);

  return checkGateway(port, child, attempts - 1, error);
};

export const waitForGateway = (port, child) => checkGateway(port, child, 50);

const waitUntilDeadline = async (deadline, check, expired) => {
  if (Date.now() >= deadline) {
    return expired();
  }

  if (check()) {
    return true;
  }

  await sleep(50);

  return waitUntilDeadline(deadline, check, expired);
};

export const waitForFile = async (file, timeoutMs = 3000) => {
  await waitUntilDeadline(
    Date.now() + timeoutMs,
    () => fs.existsSync(file),
    () => {
      throw new Error(`timed out waiting for ${file}`);
    },
  );
};

const processIsAlive = (pid) => {
  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    if (error?.code === "ESRCH") {
      return false;
    }

    throw error;
  }
};

export const waitForProcessExit = (pid, timeoutMs = 4000) => {
  const exited = () => !processIsAlive(pid);

  return waitUntilDeadline(Date.now() + timeoutMs, exited, exited);
};

export const stopFixtureDescendants = (workspace) => {
  let cleanupError = null;

  for (const name of [
    "success-child.pid",
    "timeout-child.pid",
    "timeout-parent.pid",
    "abort-child.pid",
    "abort-parent.pid",
  ]) {
    const pidFile = path.join(workspace, name);

    if (!fs.existsSync(pidFile)) {
      continue;
    }

    const pid = Number(fs.readFileSync(pidFile, "utf-8"));

    if (!Number.isInteger(pid)) {
      continue;
    }

    try {
      process.kill(pid, "SIGKILL");
    } catch (error) {
      cleanupError ??= error?.code === "ESRCH" ? null : error;
    }
  }

  return cleanupError;
};

export const assertFixtureProcessExited = async (pidFile, label, fail) => {
  await waitForFile(pidFile);
  const pid = Number(fs.readFileSync(pidFile, "utf-8"));

  if (!Number.isInteger(pid) || !(await waitForProcessExit(pid))) {
    fail(`${label} ${pid} alive`);
  }
};
