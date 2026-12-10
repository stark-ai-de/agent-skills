export const qualityBuildPrerequisites = new Map(
  ["check", "check:changed", "report", "fix", "baseline:prune", "lint:types"].map((command) => [
    `prequality:${command}`,
    "pnpm --silent --filter @stark-ai-de/bionic-reading run build",
  ]),
);
