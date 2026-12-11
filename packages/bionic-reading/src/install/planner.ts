import { checkFiles } from "./preconditions.js";
import { pendingRecovery } from "./recovery-diagnosis.js";
import { gt } from "semver";
import { conflictStatus } from "./receipt.js";
import type { HostPlatform } from "./supported-host.js";
import { supportsHost } from "./supported-host.js";
import { precedenceConflict } from "../hosts/precedence.js";
import { randomUUID } from "node:crypto";
import { adapter, normalizeTarget, readOwnership } from "./plan-adapter.js";
import { recordEffects } from "./record-effects.js";
import type { PlanRequest, Conflict } from "./plan-types.js";
import type { PreparedInstallation } from "./operation-types.js";
import type { InstallationState } from "./state-types.js";
import { RUNTIME_VERSION } from "./state.js";
import { statePath } from "./state-paths.js";

const preferences = (request: PlanRequest, existing: InstallationState | null): PlanRequest => {
  if (request.workflow === "uninstall" || !existing) {
    return request;
  }

  const strategy = existing.strategy === "manual" ? "auto" : existing.strategy;

  return {
    ...request,
    requestedStrategy: request.requestedStrategy ?? strategy,
    optionOverrides: { ...existing.options, ...request.optionOverrides },
  };
};

const compatibility = async (
  prepared: PreparedInstallation,
  existing: InstallationState | null,
  host?: HostPlatform,
): Promise<Conflict | undefined> => {
  const { target, workflow } = prepared.request;
  const failure = (code: string, message: string) => ({ code, target: target.configRoot, message });

  if (workflow === "uninstall") {
    if (!existing && prepared.execution.length) {
      return failure(
        "missing-state",
        "Ownership state is required before removing candidate artifacts.",
      );
    }

    return undefined;
  }

  const requested = prepared.request.requestedStrategy;
  const supported = new Set([undefined, "auto", prepared.publicPlan.strategy]);

  if (!supported.has(requested)) {
    return failure(
      "unsupported-strategy",
      `The selected host does not support the requested ${requested} strategy.`,
    );
  }

  if (target.version === null) {
    return failure(
      "manual-required",
      "The target host version could not be established; use the generated prompt or provide qualified host evidence.",
    );
  }

  if (!supportsHost(target, host)) {
    return failure(
      "manual-required",
      `${target.agent} ${target.version} has no qualified capability record for this platform.`,
    );
  }

  return await precedenceConflict(target, existing);
};

const stop = (prepared: PreparedInstallation, conflict: Conflict) => {
  prepared.publicPlan.conflicts.unshift(conflict);
  prepared.execution.length = 0;
  prepared.publicPlan.changes.length = 0;

  if (conflictStatus(conflict.code) === "manual-required") {
    prepared.publicPlan.strategy = "manual";
  }
};

const needsRecord = (prepared: PreparedInstallation, existing: InstallationState | null) => {
  if (prepared.publicPlan.conflicts.length) {
    return false;
  }

  if (prepared.execution.length) {
    return true;
  }

  return (
    existing !== null &&
    (prepared.request.workflow === "uninstall" || existing.installerVersion !== RUNTIME_VERSION)
  );
};

const downgradeConflict = (request: PlanRequest, state: InstallationState | null) => {
  if (state && request.workflow !== "uninstall" && gt(state.installerVersion, RUNTIME_VERSION)) {
    return {
      code: "runtime-downgrade",
      target: statePath(request.target),
      message: `This profile is owned by version ${state.installerVersion}. Use that installer or a newer release.`,
    };
  }

  return null;
};

const blockingConflict = async (
  request: PlanRequest,
  state: InstallationState | null,
  error: { code: string; message: string } | null,
) => {
  const ownership = error ?? downgradeConflict(request, state);
  const pending = await pendingRecovery(request.target);

  return pending ?? (ownership && { ...ownership, target: statePath(request.target) });
};

const withVersion = (prepared: PreparedInstallation, existing: InstallationState | null) => ({
  ...prepared,
  recordedVersion: existing?.installerVersion ?? null,
});

export interface PlannedInstallation extends PreparedInstallation {
  recordedVersion: string | null;
}

export const planInstallation = async (
  request: PlanRequest,
  host?: HostPlatform,
): Promise<PlannedInstallation> => {
  const target = await normalizeTarget(request.target);
  const { existing, error } = await readOwnership(target);
  const prepared = await adapter(preferences({ ...request, target }, existing), existing);

  const blocker = await blockingConflict(prepared.request, existing, error);

  if (blocker) {
    stop(prepared, blocker);

    return withVersion(prepared, existing);
  }

  if (request.workflow === "update" && !existing && !prepared.publicPlan.conflicts.length) {
    stop(prepared, {
      code: "not-installed",
      target: target.configRoot,
      message: "Update requires an owned installation.",
    });

    return withVersion(prepared, existing);
  }

  const conflict = await compatibility(prepared, existing, host);

  if (conflict) {
    stop(prepared, conflict);
  }

  if (needsRecord(prepared, existing)) {
    await recordEffects(prepared, existing);

    const fileConflict = await checkFiles(prepared);

    if (fileConflict) {
      stop(prepared, fileConflict);
    }
  }

  prepared.publicPlan.planId = randomUUID();

  return withVersion(prepared, existing);
};
