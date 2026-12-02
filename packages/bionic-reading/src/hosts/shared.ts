import { randomUUID } from "node:crypto";
import type {
  FormattingOptions,
  InstallationPlan,
  PlanRequest,
  PreparedInstallation,
  Strategy,
} from "../install/types.js";
import { DEFAULT_FORMATTING_OPTIONS } from "../prompt.js";
import { RUNTIME_VERSION } from "../install/state.js";

export function optionsFor(request: PlanRequest): FormattingOptions {
  return request.workflow === "uninstall"
    ? DEFAULT_FORMATTING_OPTIONS
    : { ...DEFAULT_FORMATTING_OPTIONS, ...request.optionOverrides };
}
export function basePlan(
  request: PlanRequest,
  strategy: Strategy,
  effectiveOptions: FormattingOptions | null,
): InstallationPlan {
  return {
    schemaVersion: 1,
    planId: randomUUID(),
    target: request.target,
    runtimeVersion: RUNTIME_VERSION,
    strategy,
    effectiveOptions,
    changes: [],
    conflicts: [],
    requiresReload: true,
  };
}
export function emptyPrepared(request: PlanRequest, strategy: Strategy): PreparedInstallation {
  return {
    publicPlan: basePlan(
      request,
      strategy,
      request.workflow === "uninstall" ? null : optionsFor(request),
    ),
    request,
    execution: [],
  };
}
