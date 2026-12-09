import { RUNTIME_VERSION } from "../install/state.js";
import type { InstallationState } from "../install/state-types.js";
import type { Conflict, PlanRequest } from "../install/plan-types.js";
import type { ProcessOperation } from "../install/operation-types.js";
import { PI_PACKAGE, piSettingsPath, selectedPiSource } from "./pi-packages.js";

interface PackagePlan {
  conflict?: Conflict;
  operation?: ProcessOperation;
}

const replacement = (
  cwd: string,
  current: string | null,
  desired: string | null,
): ProcessOperation => ({
  kind: "process",
  executable: "pi",
  cwd,
  args: desired !== null && desired !== "" ? ["install", desired] : ["remove", String(current)],
  compensateArgs:
    current !== null && current !== "" ? ["install", current] : ["remove", String(desired)],
  beforeSource: current,
  afterSource: desired,
});

const recordedSource = (state: InstallationState | null) =>
  state?.effects.find((effect) => effect.kind === "pi-package")?.path ?? null;

const alreadyRemoved = (request: PlanRequest, current: string | null) =>
  request.workflow === "uninstall" && current === null;

export const planPiPackage = async (
  request: PlanRequest,
  state: InstallationState | null,
): Promise<PackagePlan> => {
  const cwd = request.target.configRoot;
  const target = piSettingsPath(cwd);
  let current: string | null;

  try {
    current = await selectedPiSource(cwd);
  } catch {
    return {
      conflict: {
        code: "package-declaration-conflict",
        target,
        message: "Pi package settings could not be verified.",
      },
    };
  }

  if (alreadyRemoved(request, current)) {
    return {};
  }

  const owned = recordedSource(state);

  if (current !== owned) {
    return {
      conflict: {
        code: "package-declaration-drift",
        target,
        message:
          "Pi's current package declaration differs from the recorded personal installation.",
      },
    };
  }

  const desired = request.workflow === "uninstall" ? null : `npm:${PI_PACKAGE}@${RUNTIME_VERSION}`;

  if (desired !== null && String(current).startsWith("npm:@stark-ai/bionic-reading@")) {
    return {
      conflict: {
        code: "package-declaration-conflict",
        target,
        message:
          "Uninstall this Pi profile's former @stark-ai/bionic-reading package, then run setup with @stark-ai-de/bionic-reading. Keep the same --config-root.",
      },
    };
  }

  if (desired === current) {
    return {};
  }

  return { operation: replacement(cwd, current, desired) };
};
