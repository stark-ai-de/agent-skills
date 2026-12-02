import os from "node:os";
import path from "node:path";
import type { AgentId, Target } from "../install/types.js";

export function resolveTarget(agent: AgentId, explicitRoot?: string): Target {
  let configRoot = explicitRoot;
  const evidence = explicitRoot ? ["explicit config root"] : ["documented personal profile"];
  if (!configRoot) {
    if (agent === "codex") configRoot = process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");
    else if (agent === "claude-code")
      configRoot = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
    else if (agent === "opencode")
      configRoot = path.join(
        process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"),
        "opencode",
      );
    else configRoot = process.env.PI_CODING_AGENT_DIR ?? path.join(os.homedir(), ".pi", "agent");
  }
  return { agent, version: null, configRoot: path.resolve(configRoot), scope: "user", evidence };
}
