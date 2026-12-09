import { readState, RUNTIME_VERSION } from "./state.js";
import type { PreparedInstallation } from "./operation-types.js";
import type { PlanRequest } from "./plan-types.js";
import type { OperationReceipt } from "./state-types.js";

export const conflictStatus = (code: string): "manual-required" | "not-installed" | "conflict" => {
  if (code === "unsupported-strategy" || code === "manual-required") {
    return "manual-required";
  }

  return code === "not-installed" ? "not-installed" : "conflict";
};

const installedVersion = async (target: PreparedInstallation["request"]["target"]) => {
  const state = await readState(target).catch(() => null);

  return state?.installerVersion ?? null;
};

export const nextActions = (status: OperationReceipt["status"], request: PlanRequest): string[] => {
  if (status === "not-installed" && request.workflow === "update") {
    return [
      `Run bionic-reading setup --agent ${request.target.agent} with --config-root set to ${request.target.configRoot}.`,
    ];
  }

  if (status === "manual-required") {
    return ["Run bionic-reading prompt to obtain the manual instructions."];
  }

  if (status === "conflict") {
    return ["Review the reported conflict and run doctor for this profile after reconciliation."];
  }

  if (status === "configured" || status === "unchanged") {
    return ["Reload the host or start a fresh session, then observe a prose response."];
  }

  if (status === "removed") {
    return ["Reload any running host session to discard cached instructions."];
  }

  return [];
};

export const receipt = async (
  prepared: PreparedInstallation,
  status: OperationReceipt["status"],
  changedPaths: string[],
): Promise<OperationReceipt> => ({
  schemaVersion: 1,
  operation: prepared.request.workflow,
  target: prepared.publicPlan.target,
  strategy: prepared.publicPlan.strategy,
  runtimeVersion: RUNTIME_VERSION,
  installationVersion: await installedVersion(prepared.request.target),
  status,
  verification: {
    artifact: status === "configured" || status === "unchanged" ? "pass" : "not-run",
    effectiveConfig: prepared.publicPlan.conflicts.some((conflict) => conflict.code === "shadowed")
      ? "shadowed"
      : "unknown",
    hostLoad: "not-run",
    observedOutput: "not-run",
  },
  changedPaths,
  conflicts: prepared.publicPlan.conflicts,
  nextActions: [...nextActions(status, prepared.request), ...(prepared.hostChecks ?? [])],
});
