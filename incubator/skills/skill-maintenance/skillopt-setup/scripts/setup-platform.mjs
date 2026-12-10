import { createCommandTools } from "./command-tools.mjs";
import { redactLocalOutput as redact } from "./diagnostic-redaction.mjs";
import { spawnSync } from "node:child_process";

const run = function run(root, command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd || root,
    encoding: "utf-8",
    stdio: options.inherit ? "inherit" : "pipe",
    timeout: options.timeout || 600_000,
  });

  if (result.status !== 0) {
    const output = redact([result.stdout, result.stderr].filter(Boolean).join("\n"));
    throw new Error(`${command} ${args.join(" ")} failed\n${output}`);
  }

  return redact(result.stdout || result.stderr || "");
};

export const createSetupPlatform = (root) => ({
  ...createCommandTools({ cwd: root, stdout: redact, stderr: redact }),
  run: (command, args, options) => run(root, command, args, options),
});
