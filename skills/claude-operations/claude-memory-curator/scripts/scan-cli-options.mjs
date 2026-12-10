import os from "node:os";
import path from "node:path";
import { usage } from "./scan-reporting.mjs";
import { expandHome } from "./lib/shared/common/cli-paths.mjs";
import { parseCliOptions } from "./lib/shared/common/cli-options.mjs";

export const parseArgs = function parseArgs({ showUsage = usage, allowMaxFindings = true } = {}) {
  const values = new Map([
    ["--repo", ["repo"]],
    ["--claude-home", ["claudeHome"]],
    ["--memory-dir", ["explicitMemoryDir"]],
  ]);

  if (allowMaxFindings) {
    values.set("--max-findings", ["maxFindings", "a positive integer"]);
  }

  const options = parseCliOptions({
    usage: showUsage,
    values,
    defaults: {
      repo: process.cwd(),
      claudeHome: path.join(os.homedir(), ".claude"),
      explicitMemoryDir: null,
      format: "text",
      maxFindings: 100,
    },
  });

  return {
    ...options,
    claudeHome: expandHome(options.claudeHome),
    explicitMemoryDir: options.explicitMemoryDir ? expandHome(options.explicitMemoryDir) : null,
    repo: path.resolve(options.repo),
  };
};
