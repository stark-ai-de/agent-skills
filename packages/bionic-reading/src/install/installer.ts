import { diagnosePiInstallation } from "./pi-removal.js";
import { receipt } from "./receipt.js";
import { precedenceConflict } from "../hosts/precedence.js";
import { adapter, normalizeTarget, readOwnership } from "./plan-adapter.js";
import { pendingRecovery, recoveryActions } from "./recovery-diagnosis.js";
import { statePath } from "./state-paths.js";
import type { InstallationState } from "./state-types.js";
import type { Target } from "./target-types.js";

export { planInstallation } from "./planner.js";

export { applyInstallation } from "./apply.js";

const inspectionWorkflow = (state: InstallationState | null) =>
  state?.target.agent === "pi" && state.status === "installed" ? "update" : "uninstall";

export const inspectInstallation = async (target: Target) => {
  const normalized = await normalizeTarget(target);
  const { existing, error } = await readOwnership(normalized);

  const prepared = await adapter(
    { workflow: inspectionWorkflow(existing), target: normalized },
    existing,
  );

  const hasPackage = prepared.execution.some((operation) => operation.kind === "process");
  prepared.execution.length = 0;
  prepared.publicPlan.changes.length = 0;

  if (error) {
    prepared.publicPlan.conflicts.push({ ...error, target: statePath(normalized) });
  }

  const pending = await pendingRecovery(normalized);

  if (pending) {
    prepared.publicPlan.conflicts.unshift(pending);
    const result = await receipt(prepared, "conflict", []);

    return {
      ...result,
      operation: "doctor" as const,
      nextActions: await recoveryActions(normalized),
    };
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

  return { ...diagnosePiInstallation(result, existing, hasPackage), operation: "doctor" as const };
};
