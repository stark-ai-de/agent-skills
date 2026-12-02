import { planInstallation as planForPlatform } from "../../src/install/installer.js";
import type { PlanRequest } from "../../src/install/plan-types.js";

export const planInstallation = (request: PlanRequest) =>
  planForPlatform(request, { platform: "linux", arch: "x64", distribution: "nixos", wsl: true });
