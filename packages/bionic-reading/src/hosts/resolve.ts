import { execFile } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { AgentId, Target } from "../install/target-types.js";

const execFileAsync = promisify(execFile);

async function detectVersion(agent: AgentId): Promise<string | null> {
  const executable = agent === "claude-code" ? "claude" : agent;

  try {
    const { stdout, stderr } = await execFileAsync(executable, ["--version"], {
      timeout: 5000,
      windowsHide: true,
    });

    const match = `${stdout}\n${stderr}`.match(/\b\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?\b/u);

    return match?.[0] ?? null;
  } catch {
    return null;
  }
}

export async function resolveTarget(agent: AgentId, explicitRoot?: string): Promise<Target> {
  let configRoot = explicitRoot;
  const evidence = [explicitRoot ? "explicit config root" : "documented personal profile"];

  if (!configRoot) {
    if (agent === "codex") {configRoot = process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex");}
    else if (agent === "claude-code")
      {configRoot = process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");}
    else if (agent === "opencode")
      {configRoot = path.join(
        process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"),
        "opencode",
      );}
    else {configRoot = process.env.PI_CODING_AGENT_DIR ?? path.join(os.homedir(), ".pi", "agent");}
  }

  const version = await detectVersion(agent);

  if (version) {evidence.push(`verified ${agent} --version`);}
  return { agent, version, configRoot: path.resolve(configRoot), scope: "user", evidence };
}
