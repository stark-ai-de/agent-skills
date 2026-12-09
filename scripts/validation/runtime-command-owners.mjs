export const productRootCommands = new Map([
  [
    "validate:mcp-hosting",
    {
      command:
        "node scripts/validation/mcp-hosting/build.mjs && node --test scripts/validation/mcp-hosting/*.test.mjs",
      surface: "package:root:focus-node",
    },
  ],
  [
    "package:focus-plugin",
    { command: "node scripts/plugin/package-focus-plugin.mjs", surface: "package:root:focus-node" },
  ],
  [
    "validate:focus-plugin",
    {
      command:
        "node --test scripts/validation/test-focus-plugin.mjs scripts/validation/test-focus-release-preparation.mjs scripts/validation/test-focus-workflows.mjs scripts/validation/test-bionic-release-preparation.mjs",
      surface: "package:root:focus-node",
    },
  ],
  [
    "validate:focus-mcp",
    {
      command:
        "pnpm --filter @stark-ai-de/bionic-reading run build && pnpm --filter @stark-ai/focus-mcp run build && pnpm --filter @stark-ai/focus-mcp run typecheck && pnpm --filter @stark-ai/focus-mcp run test && pnpm --filter @stark-ai/focus-mcp run test:pack",
      surface: "package:root:pnpm-orchestration",
    },
  ],
  [
    "validate:bionic-reading",
    {
      command:
        "node scripts/bionic-reading/sync-prompt.mjs --check && pnpm --filter @stark-ai-de/bionic-reading run typecheck && pnpm --filter @stark-ai-de/bionic-reading run test && pnpm --filter @stark-ai-de/bionic-reading run test:pack",
      surface: "package:root:pnpm-orchestration",
    },
  ],
  [
    "validate:ads-mcp",
    {
      command: "node --test packages/openai-ads-mcp/test/*.test.mjs",
      surface: "package:root:ads-mcp-node",
    },
  ],
  [
    "validate:ads-plugin",
    {
      command:
        "node scripts/plugin/validate-ads-plugin.mjs && node --test scripts/validation/test-ads-plugin.mjs",
      surface: "package:root:ads-plugin-node",
    },
  ],
  [
    "package:ads-plugin",
    {
      command: "node scripts/plugin/package-ads-plugin.mjs",
      surface: "package:root:ads-plugin-node",
    },
  ],
]);

export const nodeAutomationOwners = new Map([
  [
    ".github/workflows/focus-validation.yml",
    {
      surface: "ci:focus:node",
      requiredText: "node --test skill-evals/stark-ai-focus/router.test.mjs",
    },
  ],
  [
    ".github/workflows/release-bionic-reading.yml",
    { surface: "ci:focus:node", requiredText: "node scripts/bionic-reading/prepare-release.mjs" },
  ],
  [
    ".github/workflows/release-focus-plugin.yml",
    { surface: "ci:focus:node", requiredText: "node scripts/plugin/prepare-focus-release.mjs" },
  ],
  [
    ".github/workflows/deploy-focus-mcp.yml",
    {
      surface: "ci:focus:node",
      requiredText: "node -p \"require('./packages/focus-mcp/package.json').version\"",
    },
  ],
  [
    ".github/actions/post-release-subjects/action.yml",
    {
      surface: "ci:historical-tag:node",
      requiredText: 'node "$RUNNER_TEMP/post-release-contract/scripts/release/',
    },
  ],
  [
    ".github/workflows/post-release-evidence.yml",
    {
      surface: "ci:historical-tag:node",
      requiredText: "node scripts/release/",
    },
  ],
]);
