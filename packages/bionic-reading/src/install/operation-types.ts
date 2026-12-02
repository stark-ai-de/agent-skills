import type { InstallationPlan, PlanRequest } from "./plan-types.js";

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
  beforeSource: string | null;
  afterSource: string | null;
}

export type PreparedOperation = WriteFileOperation | ProcessOperation;

export interface PreparedInstallation {
  publicPlan: InstallationPlan;
  request: PlanRequest;
  execution: PreparedOperation[];
  hostChecks?: string[];
}
