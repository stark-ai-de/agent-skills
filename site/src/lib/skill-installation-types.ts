export type SkillInstallHost = "claude-code" | "codex" | "cursor" | "pi";

export type SkillTargetRuntime = "claude-code" | "codex" | "cursor";

export interface SkillInstallCommand {
  command: string;
  globalCommand?: string;
  host: SkillInstallHost;
}
