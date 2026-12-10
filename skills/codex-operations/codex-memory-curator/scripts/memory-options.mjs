import os from "node:os";
import path from "node:path";
import { parseCliOptions } from "./generated/shared/common/cli-options.mjs";

export const parseMemoryOptions = function parseMemoryOptions(usage, scan = false) {
  const values = new Map([["--codex-home", ["codexHome"]]]);
  const flags = new Map([["--json", ["format", "json"]]]);

  if (scan) {
    values.set("--max-findings", ["maxFindings", "a positive integer"]);
    flags.set("--include-generated-evidence", ["includeGeneratedEvidence", true]);
  }

  return parseCliOptions({
    usage,
    values,
    flags,
    defaults: {
      codexHome: process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
      format: "text",
      includeGeneratedEvidence: false,
      maxFindings: 100,
    },
  });
};
