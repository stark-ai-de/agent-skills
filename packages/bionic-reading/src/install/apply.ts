import { mkdir, rmdir } from "node:fs/promises";
import path from "node:path";
import { finishDirectoryCleanup } from "./state-directories.js";
import { pendingRecovery } from "./recovery-diagnosis.js";
import { atomicWrite } from "./file-operations.js";
import { conflictStatus, receipt } from "./receipt.js";
import { checkFiles } from "./preconditions.js";
import { recordRecovery } from "./recovery-journal.js";
import { lockPath, journalPath } from "./state-paths.js";
import { compensate, executeOperations } from "./apply-operations.js";
import type { AppliedOperations } from "./apply-operations.js";
import type { PreparedInstallation } from "./operation-types.js";

const executeLocked = async (prepared: PreparedInstallation) => {
  const { target } = prepared.publicPlan;
  const applied: AppliedOperations = { files: [], processes: [], paths: [] };

  try {
    const pending = await pendingRecovery(target);

    if (pending) {
      prepared.publicPlan.conflicts.unshift(pending);

      return receipt(prepared, "conflict", []);
    }

    const precondition = await checkFiles(prepared);

    if (precondition) {
      prepared.publicPlan.conflicts.push(precondition);

      return receipt(prepared, "conflict", []);
    }

    const recovery = await recordRecovery(prepared);
    const partial = await executeOperations(prepared, applied);

    if (prepared.publicPlan.conflicts.every((conflict) => conflict.code === "pi-unavailable")) {
      // Keep the journal discoverable until the private recovery copy is gone.
      await atomicWrite(recovery, null);
      await atomicWrite(journalPath(target), null);
    }

    return (
      partial ??
      receipt(
        prepared,
        prepared.request.workflow === "uninstall" ? "removed" : "configured",
        applied.paths,
      )
    );
  } catch (error) {
    await compensate(applied);
    prepared.publicPlan.conflicts.push({
      code: "operation-failed",
      target: target.configRoot,
      message: error instanceof Error ? error.message : String(error),
    });

    return receipt(prepared, "failed", applied.paths);
  }
};

const acquire = async (lock: string) => {
  await mkdir(path.dirname(lock), { recursive: true, mode: 0o700 });

  try {
    await mkdir(lock, { mode: 0o700 });

    return true;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "EEXIST") {
      return false;
    }

    throw error;
  }
};

export const applyInstallation = async (prepared: PreparedInstallation) => {
  const [first] = prepared.publicPlan.conflicts;

  if (first) {
    return receipt(prepared, conflictStatus(first.code), []);
  }

  if (!prepared.execution.length) {
    const pending = await pendingRecovery(prepared.publicPlan.target);

    if (pending) {
      prepared.publicPlan.conflicts.unshift(pending);

      return receipt(prepared, "conflict", []);
    }

    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "not-installed" : "unchanged",
      [],
    );
  }

  const { target } = prepared.publicPlan;
  const lock = lockPath(target);

  if (!(await acquire(lock))) {
    prepared.publicPlan.conflicts.push({
      code: "lock-conflict",
      target: lock,
      message:
        "The profile is locked. Wait for the active installer to finish and retry once. If the lock persists, inspect the owner before manual recovery.",
    });

    return receipt(prepared, "conflict", []);
  }

  try {
    const result = await executeLocked(prepared);

    return await finishDirectoryCleanup(target, result);
  } finally {
    await rmdir(lock);
  }
};
