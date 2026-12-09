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
