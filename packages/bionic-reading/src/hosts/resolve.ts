import { spawn } from "node:child_process";
import { once } from "node:events";
import { canonicalRoot } from "../install/canonical-root.js";
import { entryAt } from "../install/private-storage.js";
import os from "node:os";
import path from "node:path";
import type { Readable } from "node:stream";
import type { AgentId, Target } from "../install/target-types.js";

const readVersionOutput = async (stream: Readable): Promise<string> => {
  const chunks: Buffer[] = [];
  const input: AsyncIterable<unknown> = stream;
  let bytes = 0;

  for await (const chunk of input) {
    if (!Buffer.isBuffer(chunk)) {
      throw new TypeError("Host version output must contain bytes.");
    }

    bytes += chunk.length;

    if (bytes > 1024 * 1024) {
      throw new Error("Host version output exceeds the one-megabyte limit.");
    }

    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf-8");
};

const versionOutput = async (executable: string): Promise<string> => {
  const child = spawn(executable, ["--version"], {
    timeout: 5000,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  try {
    const [stdout, stderr] = await Promise.all([
      readVersionOutput(child.stdout),
      readVersionOutput(child.stderr),
      once(child, "close"),
    ]);

    if (child.exitCode !== 0) {
      throw new Error("The host version command did not succeed.");
    }

    return `${stdout}\n${stderr}`;
  } finally {
    if (child.exitCode === null) {
      child.kill();
    }
  }
};

const detectVersion = async (agent: AgentId): Promise<string | null> => {
  const executable = agent === "claude-code" ? "claude" : agent;

  try {
    const output = await versionOutput(executable);
    const match = /\bv?(?<version>\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)\b/u.exec(output);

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

  const evidence = [
    explicitRoot !== undefined && explicitRoot !== ""
      ? "explicit config root"
      : "documented personal profile",
  ];

  const version = await detectVersion(agent);

  if (version !== null && version !== "") {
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

const insideRepository = async (directory: string, personalHome: string): Promise<boolean> => {
  const parent = path.dirname(directory);

  if (directory === parent || path.relative(directory, personalHome) === "") {
    return false;
  }

  if (await entryAt(path.join(directory, ".git"))) {
    return true;
  }

  return await insideRepository(parent, personalHome);
};

export const isProjectProfile = async (target: Target, cwd = process.cwd()): Promise<boolean> => {
  const [profile, working, personalHome] = await Promise.all([
    canonicalRoot(target.configRoot),
    canonicalRoot(cwd),
    canonicalRoot(os.homedir()),
  ]);

  const directory = path.dirname(profile);
  const expected = path.join(directory, projectDirectory[target.agent]);

  if (
    path.relative(expected, profile) === "" &&
    (await insideRepository(directory, personalHome))
  ) {
    return true;
  }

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
