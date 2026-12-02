import { diagnosePiRemoval } from "./pi-removal.js";
import { receipt } from "./receipt.js";
import { precedenceConflict } from "../hosts/precedence.js";
import { adapter, normalizeTarget, readOwnership } from "./plan-adapter.js";
import { readOptional } from "./edits.js";
import { journalPath, statePath } from "./state-paths.js";
import type { Target } from "./target-types.js";

export { planInstallation } from "./planner.js";

export { applyInstallation } from "./apply.js";

export const inspectInstallation = async (target: Target) => {
  const normalized = await normalizeTarget(target);
  const { existing, error } = await readOwnership(normalized);
  const prepared = await adapter({ workflow: "uninstall", target: normalized }, existing);
  const hasPackage = prepared.execution.some((operation) => operation.kind === "process");
  prepared.execution.length = 0;
  prepared.publicPlan.changes.length = 0;

  if (error) {
    prepared.publicPlan.conflicts.push({ ...error, target: statePath(normalized) });
  }

  if (!prepared.publicPlan.conflicts.length && (await readOptional(journalPath(normalized)))) {
    prepared.publicPlan.conflicts.push({
      code: "recovery-required",
      target: journalPath(normalized),
      message: "A pending operation requires manual reconciliation.",
    });
  }

  const status = existing ? "unchanged" : "not-installed";
  const conflict = await precedenceConflict(normalized, existing);

  if (conflict) {
    prepared.publicPlan.conflicts.push(conflict);
  }

  const result = await receipt(
    prepared,
    prepared.publicPlan.conflicts.length ? "conflict" : status,
    [],
  );

  return { ...diagnosePiRemoval(result, existing, hasPackage), operation: "doctor" as const };
};
