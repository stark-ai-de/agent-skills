import path from "node:path";
import { parseCliOptions } from "./generated/shared/common/cli-options.mjs";

export const parseContextOptions = function parseContextOptions(usage, scan = false) {
  const values = new Map([
    ["--repo", ["repo"]],
    ["--memory-bank", ["memoryBanks"]],
  ]);

  const flags = new Map([["--json", ["format", "json"]]]);

  if (scan) {
    values.set("--max-findings", ["maxFindings", "a positive integer"]);
    flags.set("--exclude-agents", ["includeAgents", false]);
  }

  const options = parseCliOptions({
    usage,
    values,
    flags,
    defaults: {
      repo: process.cwd(),
      memoryBanks: [],
      format: "text",
      maxFindings: 100,
      includeAgents: true,
    },
  });

  return { ...options, repo: path.resolve(options.repo) };
};
