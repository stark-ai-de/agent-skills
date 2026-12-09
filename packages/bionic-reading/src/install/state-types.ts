import type { Conflict, InstallationPlan } from "./plan-types.js";
import type { OwnedRegion } from "./operation-types.js";
import type { FormattingOptions, Strategy, Target, Workflow } from "./target-types.js";

export interface Verification {
  artifact: "pass" | "fail" | "not-run";
  effectiveConfig: "pass" | "shadowed" | "unknown" | "not-run";
  hostLoad: "pass" | "fail" | "not-run";
  observedOutput: "pass" | "fail" | "not-run";
}

export interface OperationReceipt {
  schemaVersion: 1;
  operation: Workflow;
  target: Target;
  strategy: Strategy;
  runtimeVersion: string;
  installationVersion: string | null;
  status:
    | "planned"
    | "configured"
    | "unchanged"
    | "removed"
    | "not-installed"
    | "manual-required"
    | "conflict"
    | "partial"
    | "failed";
  verification: Verification;
  plan?: InstallationPlan;
  changedPaths: string[];
  conflicts: Conflict[];
  nextActions: string[];
}

export interface OwnedEffect {
  kind: OwnedRegion["kind"] | "pi-package";
  path: string;
  beforeDigest: string | null;
  afterDigest: string | null;
  beforeValue?: unknown;
  afterValue?: unknown;
}

export interface InstallationState {
  schemaVersion: 1;
  installerVersion: string;
  target: Target;
  strategy: Strategy;
  options: FormattingOptions | null;
  effects: OwnedEffect[];
  status: "installed" | "pending";
}
