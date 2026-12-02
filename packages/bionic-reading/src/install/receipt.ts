import { readState, RUNTIME_VERSION } from "./state.js";
import type { PreparedInstallation } from "./operation-types.js";
import type { OperationReceipt } from "./state-types.js";

export const conflictStatus = (code: string) => {
  if (code === "unsupported-strategy" || code === "manual-required") {
    return "manual-required";
  }

  return code === "not-installed" ? "not-installed" : "conflict";
};

const installedVersion = async (target: PreparedInstallation["request"]["target"]) => {
  const state = await readState(target).catch(() => null);

  return state?.installerVersion ?? null;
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
  nextActions:
    prepared.publicPlan.requiresReload && status === "configured"
      ? ["Reload the host or start a fresh session, then observe a prose response."]
      : [],
});
