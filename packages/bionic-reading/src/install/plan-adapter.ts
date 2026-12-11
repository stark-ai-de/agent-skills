import { readState } from "./state.js";
import { planClaudeCode } from "../hosts/claude-code.js";
import { planCodex } from "../hosts/codex.js";
import { planOpenCode } from "../hosts/opencode.js";
import { planPi } from "../hosts/pi.js";
import { canonicalRoot } from "./canonical-root.js";
import { UnsupportedStateSchemaError } from "./unsupported-state-schema-error.js";
import type { Target } from "./target-types.js";
import type { PlanRequest } from "./plan-types.js";
import type { PreparedInstallation } from "./operation-types.js";
import type { InstallationState } from "./state-types.js";

export const normalizeTarget = async (target: Target): Promise<Target> => ({
  ...target,
  configRoot: await canonicalRoot(target.configRoot),
});

export const adapter = async (
  request: PlanRequest,
  state: InstallationState | null,
): Promise<PreparedInstallation> => {
  if (request.target.agent === "codex") {
    return await planCodex(request, state);
  }

  if (request.target.agent === "claude-code") {
    return await planClaudeCode(request, state);
  }

  if (request.target.agent === "opencode") {
    return await planOpenCode(request, state);
  }

  return await planPi(request, state);
};

interface StateConflict {
  code: string;
  message: string;
}

interface OwnershipRead {
  existing: InstallationState | null;
  error: StateConflict | null;
}

const stateConflict = (error: Error): StateConflict => ({
  code: error instanceof UnsupportedStateSchemaError ? "unsupported-state-schema" : "corrupt-state",
  message: error.message,
});

export const readOwnership = async (target: Target): Promise<OwnershipRead> => {
  try {
    return { existing: await readState(target), error: null };
  } catch (error) {
    return {
      existing: null,
      error: stateConflict(error instanceof Error ? error : new Error(String(error))),
    };
  }
};
