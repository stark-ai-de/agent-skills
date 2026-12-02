import { randomUUID } from "node:crypto";
import type { InstallationPlan, PlanRequest } from "../install/plan-types.js";
import type { PreparedInstallation } from "../install/operation-types.js";
import type { FormattingOptions, Strategy } from "../install/target-types.js";
import { DEFAULT_FORMATTING_OPTIONS } from "../prompt.js";
import { RUNTIME_VERSION } from "../install/state.js";


export const optionsFor = (request: PlanRequest): FormattingOptions =>
  request.workflow === "uninstall"
    ? DEFAULT_FORMATTING_OPTIONS
    : { ...DEFAULT_FORMATTING_OPTIONS, ...request.optionOverrides };

export const basePlan = (
  request: PlanRequest,
  strategy: Strategy,
  effectiveOptions: FormattingOptions | null,
): InstallationPlan => ({
    schemaVersion: 1,
    planId: randomUUID(),
    target: request.target,
    runtimeVersion: RUNTIME_VERSION,
    strategy,
    effectiveOptions,
    changes: [],
    conflicts: [],
    requiresReload: true,
  });

export const emptyPrepared = (
  request: PlanRequest,
  strategy: Strategy,
): PreparedInstallation => ({
    publicPlan: basePlan(
      request,
      strategy,
      request.workflow === "uninstall" ? null : optionsFor(request),
    ),
    request,
    execution: [],
  });
