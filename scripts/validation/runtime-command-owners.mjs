import { qualityBuildPrerequisites } from "../quality/build-prerequisites.mjs";

const productRootCommands = new Map([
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
        "node --test scripts/validation/test-focus-plugin.mjs scripts/validation/test-focus-source.mjs scripts/validation/test-focus-release-preparation.mjs scripts/validation/test-focus-workflows.mjs scripts/validation/test-bionic-release-preparation.mjs",
      surface: "package:root:focus-node",
    },
  ],
  [
    "validate:focus-mcp",
    {
      command:
        "pnpm --filter @stark-ai-de/bionic-reading run build && pnpm --filter @stark-ai/focus-explorer run typecheck && pnpm --filter @stark-ai/focus-explorer run test && pnpm --filter @stark-ai/focus-mcp run build && pnpm --filter @stark-ai/focus-mcp run typecheck && pnpm --filter @stark-ai/focus-mcp run test && pnpm --filter @stark-ai/focus-mcp run test:pack",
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

export const rootCommandOwners = new Map(productRootCommands);

for (const [name, command] of qualityBuildPrerequisites) {
  rootCommandOwners.set(name, { command, surface: "package:root:pnpm-orchestration" });
}

export const nodeAutomationOwners = new Map([
  [
    ".github/workflows/ads-plugin-candidate.yml",
    {
      surface: "ci:ads-plugin:node",
      requiredText: "node scripts/plugin/package-ads-plugin.mjs",
    },
  ],
  [
    ".github/workflows/memory-curator-portability.yml",
    {
      surface: "ci:memory-curator-portability:node",
      requiredText: "node scripts/validation/memory-curators/validate.mjs",
    },
  ],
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

export const internalNodeOwners = new Map([
  [
    "scripts/validation/architecture-compass/portless-guide.test.mjs",
    "internal:portless-guide:node-fixtures",
  ],
  [
    "scripts/validation/architecture-compass/qualify-portless-guide.mjs",
    "internal:portless-guide:node-fixtures",
  ],
  ["scripts/validation/post-release-contract-cases.mjs", "internal:release-standalone:node"],
  ["scripts/repo/validate-scripts.mjs", "internal:validate-scripts:syntax-check"],
  [
    "scripts/validation/drawio-diagrams/validate-fixtures.mjs",
    "internal:validate-drawio:node-children",
  ],
]);

export const internalPythonOwners = new Map([
  [
    "scripts/validation/skillopt-setup/readiness-command.mjs",
    "internal:skillopt-qualification:python",
  ],
  [
    "scripts/validation/skillopt-setup/analysis-isolation-fixtures.mjs",
    "internal:skillopt-qualification:python",
  ],
  [
    "scripts/validation/skillopt-setup/visual-isolation-fixtures.mjs",
    "internal:skillopt-qualification:python",
  ],
  [
    "scripts/validation/skillopt-setup/workspace-seeding-fixtures.mjs",
    "internal:skillopt-qualification:python",
  ],
  ["scripts/validation/lib/visual-svg-inspection-result.mjs", "internal:visual-validators:python"],
  ["scripts/validation/lib/visual-drawio-process.mjs", "internal:visual-validators:python"],
  [
    "scripts/validation/skillopt-setup/validate-setup.mjs",
    "internal:skillopt-qualification:python",
  ],
  [
    "scripts/validation/skillopt-setup/provider-rollout-assertions.mjs",
    "internal:skillopt-qualification:python",
  ],
  ["scripts/validation/jev-capability-advisor/validate.mjs", "internal:validate-jev:python"],
  ["scripts/validation/drawio-diagrams/validate-fixtures.mjs", "internal:visual-validators:python"],
  [
    "scripts/validation/animated-readme-logo/svg-encoding-and-size.mjs",
    "internal:visual-validators:python",
  ],
  [
    "scripts/validation/animated-readme-logo/svg-finding-limits.mjs",
    "internal:visual-validators:python",
  ],
  [
    "scripts/validation/animated-readme-logo/svg-valid-input.mjs",
    "internal:visual-validators:python",
  ],
  [
    "scripts/validation/lib/visual-assertion-drawio-reports.mjs",
    "internal:visual-validators:python",
  ],
]);
