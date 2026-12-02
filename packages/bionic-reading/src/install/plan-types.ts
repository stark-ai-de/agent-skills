import type { FormattingOptions, Strategy, Target } from "./target-types.js";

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
