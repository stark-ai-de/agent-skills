import { spawnSync } from "node:child_process";
import {
  MAX_COMMAND_OUTPUT_CHARS as MAX_OUTPUT_CHARS,
  commandOutput,
} from "./render-command-diagnostics.mjs";
import { executableInfo } from "./toolset-runtime-probe.mjs";

const MAX_SPAWN_OUTPUT_CHARS = 64 * 1024;
const MAX_CANDIDATES = 12;

const BROWSER_COMMANDS = [
  "chromium",
  "chromium-browser",
  "google-chrome",
  "google-chrome-stable",
  "chrome",
  "msedge",
  "firefox",
];

export const findBrowserCandidates = function findBrowserCandidates({ env = process.env } = {}) {
  const configured = ["SVG_RASTER_BROWSER", "AGENT_BROWSER_EXECUTABLE_PATH"].find(
    (name) => env[name],
  );

  const values = configured
    ? [{ command: env[configured], source: `env:${configured}` }]
    : BROWSER_COMMANDS.map((command) => ({ command, source: "PATH" }));

  const seen = new Set();
  const candidates = [];

  for (const item of values) {
    if (seen.has(item.command)) {
      continue;
    }

    seen.add(item.command);
    const result = executableInfo(item.command, { env, args: ["--version"] });

    if (result.available || item.source.startsWith("env:")) {
      candidates.push({ ...result, source: item.source });
    }
  }

  return candidates.slice(0, MAX_CANDIDATES);
};

export const probeAgentBrowser = function probeAgentBrowser({ env = process.env } = {}) {
  const result = executableInfo("agent-browser", { env, args: ["--version"] });
  let help = "";

  if (result.available) {
    const helpResult = spawnSync("agent-browser", ["--help"], {
      encoding: "utf-8",
      env,
      timeout: 2000,
      maxBuffer: MAX_SPAWN_OUTPUT_CHARS,
    });

    help = commandOutput(helpResult, MAX_OUTPUT_CHARS, { stdoutFirst: true });
  }

  let status = "indeterminate";

  if (result.status === "missing") {
    status = "missing";
  } else if (result.status === "available" && result.version) {
    status = "present";
  }

  return {
    ...result,
    status,
    command: result.command || "agent-browser",
    browserExecutableReuse: Boolean(env.AGENT_BROWSER_EXECUTABLE_PATH),
    skillsCoreHint: /skills\s+get\s+core/u.test(help),
  };
};
