import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const contractCommands = [
  ["quality", "validate:quality"],
  ["products", "validate:metadata-mcp"],
  ["products", "validate:mcp-hosting"],
  ["products", "validate:ads-mcp"],
  ["products", "validate:ads-plugin"],
  ["products", "validate:ssh"],
  ["catalog", "validate:skills"],
  ["catalog", "validate:memory-curators"],
  ["catalog", "validate:adrs"],
  ["catalog", "validate:runtime-matrix"],
  ["catalog", "validate:ownership"],
  ["catalog", "validate:plugin-sources"],
  ["catalog", "validate:plugin-catalog"],
  ["catalog", "validate:plugin-docs"],
  ["catalog", "validate:bundles"],
  ["catalog", "validate:release-descriptor"],
  ["catalog", "validate:contract-snapshots"],
  ["catalog", "validate:traceability"],
  ["catalog", "validate:openai"],
  ["projections", "validate:projections"],
  ["catalog", "validate:plugin-evals"],
  ["catalog", "validate:network-endpoints"],
  ["catalog", "verify:supply-chain"],
  ["planning", "validate:architecture-compass"],
  ["planning", "validate:product-planning"],
  ["tooling", "lint:actions"],
  ["tooling", "validate:scripts"],
  ["projections", "validate:release-subject"],
  ["planning", "validate:codegraph-ast-grep"],
  ["tooling", "validate:drawio"],
  ["tooling", "validate:animated-readme-logo"],
  ["planning", "validate:change-impact"],
  ["catalog", "validate:review-fix-swarm"],
  ["tooling", "validate:visual-reports"],
  ["quality", "validate:site"],
];

const runContracts = (group) => {
  const commands = contractCommands.filter(([owner]) => group === undefined || owner === group);

  if (!commands.length) {
    throw new Error(`Unknown validation group: ${group}`);
  }

  for (const [, command] of commands) {
    const result = spawnSync("pnpm", ["run", command], {
      shell: process.platform === "win32",
      stdio: "inherit",
    });

    if (result.error) {
      throw result.error;
    }

    if (result.status !== 0) {
      return result.status ?? 1;
    }
  }

  return 0;
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runContracts(process.argv[2]);
}
