import { execFile } from "node:child_process";
import { canonicalRoot } from "../install/canonical-root.js";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { AgentId, Target } from "../install/target-types.js";

const execFileAsync = promisify(execFile);

const detectVersion = async (agent: AgentId): Promise<string | null> => {
  const executable = agent === "claude-code" ? "claude" : agent;

  try {
    const { stdout, stderr } = await execFileAsync(executable, ["--version"], {
      timeout: 5000,
      windowsHide: true,
    });

    const match = `${stdout}\n${stderr}`.match(
      /\bv?(?<version>\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)\b/u,
    );

    return match?.groups?.version ?? null;
  } catch {
    return null;
  }
};

const defaultRoot = (agent: AgentId): string => {
  const roots: Record<AgentId, () => string> = {
    codex: () => process.env.CODEX_HOME ?? path.join(os.homedir(), ".codex"),
    "claude-code": () => process.env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude"),
    opencode: () =>
      path.join(process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config"), "opencode"),
    pi: () => process.env.PI_CODING_AGENT_DIR ?? path.join(os.homedir(), ".pi", "agent"),
  };

  return roots[agent]();
};

export const resolveTarget = async (agent: AgentId, explicitRoot?: string): Promise<Target> => {
  const configRoot = explicitRoot ?? defaultRoot(agent);
  const evidence = [explicitRoot ? "explicit config root" : "documented personal profile"];

  const version = await detectVersion(agent);

  if (version) {
    evidence.push(`verified ${agent} --version`);
  }

  return { agent, version, configRoot: path.resolve(configRoot), scope: "user", evidence };
};

const projectDirectory = {
  codex: ".codex",
  "claude-code": ".claude",
  opencode: ".opencode",
  pi: ".pi",
};

export const isProjectProfile = async (target: Target, cwd = process.cwd()) => {
  const [profile, working, personalHome] = await Promise.all([
    canonicalRoot(target.configRoot),
    canonicalRoot(cwd),
    canonicalRoot(os.homedir()),
  ]);

  for (let parent = working; parent !== path.dirname(parent); parent = path.dirname(parent)) {
    if (path.relative(parent, personalHome) === "") {
      break;
    }

    const project = path.join(parent, projectDirectory[target.agent]);

    if (path.relative(project, profile) === "") {
      return true;
    }
  }

  return false;
};
