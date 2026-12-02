import type { BionicOptions } from "../index.js";

export type AgentId = "pi" | "codex" | "claude-code" | "opencode";
export type Workflow = "setup" | "update" | "doctor" | "uninstall";
export type Strategy = "renderer" | "prompt" | "manual";
export type FormattingOptions = Pick<BionicOptions, "prefixRatio" | "minWordLength">;

export interface Target {
  agent: AgentId;
  version: string | null;
  configRoot: string;
  scope: "user";
  evidence: string[];
}
export type PlanRequest =
  | {
      workflow: "setup" | "update";
      target: Target;
      requestedStrategy?: "auto" | "renderer" | "prompt";
      optionOverrides?: Partial<FormattingOptions>;
    }
  | { workflow: "uninstall"; target: Target };
export interface PlannedChange {
  kind: "owned-file" | "markdown-block" | "json-value" | "json-array-entry" | "pi-package";
  target: string;
  beforeDigest: string | null;
  afterDigest: string | null;
  preview: string;
}
export interface Conflict {
  code: string;
  target: string;
  message: string;
}
export interface InstallationPlan {
  schemaVersion: 1;
  planId: string;
  target: Target;
  runtimeVersion: string;
  strategy: Strategy;
  effectiveOptions: FormattingOptions | null;
  changes: PlannedChange[];
  conflicts: Conflict[];
  requiresReload: boolean;
}
export interface OwnedRegion {
  kind: "whole-file" | "markdown-block" | "json-value" | "json-array-entry";
  beforeDigest: string | null;
  afterDigest: string | null;
  beforeValue?: unknown;
  afterValue?: unknown;
}
export interface WriteFileOperation {
  kind: "write-file";
  path: string;
  before: Buffer | null;
  after: Buffer | null;
  owned: boolean;
  region?: OwnedRegion;
}
export interface ProcessOperation {
  kind: "process";
  executable: string;
  args: string[];
  cwd: string;
  compensateArgs: string[];
}
export type PreparedOperation = WriteFileOperation | ProcessOperation;
export interface PreparedInstallation {
  publicPlan: InstallationPlan;
  request: PlanRequest;
  execution: PreparedOperation[];
}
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
