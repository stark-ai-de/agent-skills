import { normalRootCommands, packageCommandRuntimes } from "../lib/runtime-selection.mjs";
import { rootCommandOwners } from "./runtime-command-owners.mjs";

const nativeRootScripts = new Set(["format", "format:check", "lint", "lint:fix"]);

const checkRootCommands = (rootScripts, findings) => {
  for (const [name, owner] of rootCommandOwners) {
    if (rootScripts[name] !== owner.command) {
      findings.push(`${name}: product tooling must preserve its declared command`);
    }
  }

  for (const name of nativeRootScripts) {
    const command = rootScripts[name];

    if (String(command) !== command || !/^(?:oxfmt|oxlint)\b/u.test(command)) {
      findings.push(`${name}: native Oxc command drifted`);
    }
  }
};

const checkRootEntrypoints = (rootScripts, findings) => {
  if (!/^node\b/u.test(rootScripts["validate:memory-curators"] ?? "")) {
    findings.push("validate:memory-curators must remain the evidenced Node.js fallback");
  }

  if (rootScripts["validate:site"] !== "pnpm --filter ./site run build") {
    findings.push("validate:site must delegate through explicit pnpm workspace orchestration");
  }

  if (
    rootScripts["qualify:shadcn-lint"] !==
    "pnpm --dir skill-evals/architecture-compass/fixtures/shadcn-lint run qualify"
  ) {
    findings.push("qualify:shadcn-lint must use pnpm to select its isolated fixture package");
  }
};

const specialSurfaces = new Map([
  ["validate:memory-curators", [/^node\b/u, "package:root:validate-memory-curators"]],
  ["validate:karakeep:python", [/^python3 -B -m unittest\b/u, "package:root:karakeep-python"]],
  [
    "validate:metadata-mcp",
    [
      /^node --test packages\/skill-metadata-mcp\/test\/\*\.test\.mjs$/u,
      "package:root:metadata-mcp-node",
    ],
  ],
  ["validate:visual-reports", [/^node\b/u, "package:root:visual-reports-node"]],
  ["validate:review-fix-swarm", [/^node\b/u, "package:root:review-fix-swarm-node"]],
  ["validate:karakeep:node", [/^node\b/u, "package:root:karakeep-node"]],
  ["build:ssh", [/^node\b/u, "package:root:ssh-node"]],
  ["test:ssh", [/^node\b/u, "package:root:ssh-node"]],
  ["validate:site", [/^pnpm\b/u, "package:root:pnpm-orchestration"]],
  ["qualify:shadcn-lint", [/^pnpm\b/u, "package:root:pnpm-orchestration"]],
  ["validate:ssh", [/^pnpm\b/u, "package:root:pnpm-orchestration"]],
]);

const selectsBun = (command) => /^(?:bun --bun\b|bun exec ")/u.test(command);

const rootSurface = (name, command) => {
  if (/^(?:oxfmt|oxlint)\b/u.test(command)) {
    return "package:root:native-oxc";
  }

  const owner = rootCommandOwners.get(name);

  if (owner?.command === command) {
    return owner.surface;
  }

  const special = specialSurfaces.get(name);

  if (special) {
    const [pattern, surface] = special;

    if (pattern.test(command)) {
      return surface;
    }
  }

  return selectsBun(command) ? "package:root:bun-default" : null;
};

const collectRuntimes = ({ source, surface, command, scripts }, { findings, occurrences }) => {
  try {
    const runtimes =
      surface === "package:root:pnpm-orchestration"
        ? ["pnpm"]
        : packageCommandRuntimes(command, scripts);

    for (const runtime of runtimes) {
      occurrences.push({ source, surface, runtime });
    }
  } catch (error) {
    findings.push(`${source}: ${error.message}`);
  }
};

export const discoverPackageScriptSurfaces = (rootScripts, siteScripts) => {
  const findings = [];
  const occurrences = [];

  checkRootCommands(rootScripts, findings);
  checkRootEntrypoints(rootScripts, findings);

  for (const [name, command] of normalRootCommands(rootScripts, occurrences)) {
    const source = `package.json#scripts.${name}`;
    const surface = rootSurface(name, command);

    if (surface) {
      collectRuntimes(
        { source, surface, command, scripts: rootScripts },
        { findings, occurrences },
      );
    } else {
      findings.push(`${source}: unclassified runtime command: ${command}`);
    }
  }

  for (const [name, command] of Object.entries(siteScripts)) {
    const source = `site/package.json#scripts.${name}`;

    if (selectsBun(command)) {
      collectRuntimes(
        { source, surface: "package:site:bun", command, scripts: siteScripts },
        { findings, occurrences },
      );
    } else {
      findings.push(`${source}: site tooling must select Bun`);
    }
  }

  return { errors: findings, occurrences };
};
