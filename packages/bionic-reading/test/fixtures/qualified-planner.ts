import { planInstallation as planForPlatform } from "../../src/install/planner.js";
import type { PlannedInstallation } from "../../src/install/planner.js";
import type { PlanRequest } from "../../src/install/plan-types.js";

export const planInstallation = (request: PlanRequest): Promise<PlannedInstallation> =>
  planForPlatform(request, { platform: "linux", arch: "x64", distribution: "nixos", wsl: true });
