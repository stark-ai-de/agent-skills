import { mkdir, rmdir } from "node:fs/promises";
import path from "node:path";
import { readOptional } from "./edits.js";
import { atomicWrite } from "./file-operations.js";
import { receipt } from "./receipt.js";
import { checkFiles } from "./preconditions.js";
import { recordRecovery } from "./recovery-journal.js";
import { lockPath, journalPath } from "./state-paths.js";
import { compensate, executeOperations } from "./apply-operations.js";
import type { AppliedOperations } from "./apply-operations.js";
import type { PreparedInstallation } from "./operation-types.js";

const conflictStatus = (code?: string) => {
  if (code === "not-installed" || code === "manual-required") {
    return code;
  }

  return "conflict";
};

const executeLocked = async (prepared: PreparedInstallation) => {
  const { target } = prepared.publicPlan;
  const applied: AppliedOperations = { files: [], processes: [], paths: [] };

  try {
    if (await readOptional(journalPath(target))) {
      prepared.publicPlan.conflicts.push({
        code: "recovery-required",
        target: journalPath(target),
        message: "A pending Bionic Reading operation must be reconciled before another mutation.",
      });

      return receipt(prepared, "conflict", []);
    }

    const precondition = await checkFiles(prepared);

    if (precondition) {
      prepared.publicPlan.conflicts.push(precondition);

      return receipt(prepared, "conflict", []);
    }

    const recovery = await recordRecovery(prepared);
    const partial = await executeOperations(prepared, applied);

    if (partial) {
      return partial;
    }

    await atomicWrite(journalPath(target), null);
    await atomicWrite(recovery, null);

    return receipt(
      prepared,
      prepared.request.workflow === "uninstall" ? "removed" : "configured",
      applied.paths,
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
      target: target.configRoot,
      message: "Another Bionic Reading operation is active for this profile.",
    });

    return receipt(prepared, "conflict", []);
  }

  try {
    return await executeLocked(prepared);
  } finally {
    await rmdir(lock);
  }
};
