import { internalNodeOwners, internalPythonOwners } from "./runtime-command-owners.mjs";

const explicitPythonSelector =
  /\b(?:spawnSync|spawn|execFileSync|execFile|run)\s*\(\s*["']python3?["']/su;

const explicitNodeSelector =
  /\b(?:spawnSync|spawn|execFileSync|execFile|check|resolveCommandPath)\s*\(\s*["']node["']/su;

const discoverInternalRuntimeSurfaces = function discoverInternalRuntimeSurfaces(
  sources,
  owners,
  { selector, label, runtime },
) {
  const findings = [];
  const occurrences = [];
  const matchedOwners = new Set();

  for (const { relativePath, text } of sources) {
    if (!selector.test(text)) {
      continue;
    }

    const surface = owners.get(relativePath);

    if (!surface) {
      findings.push(`${relativePath}: unclassified explicit ${label} script owner`);
      continue;
    }

    matchedOwners.add(relativePath);
    occurrences.push({ source: relativePath, surface, runtime });
  }

  for (const relativePath of owners.keys()) {
    if (!matchedOwners.has(relativePath)) {
      findings.push(
        `${relativePath}: registered ${label} owner no longer selects its runtime explicitly`,
      );
    }
  }

  return { errors: findings, occurrences };
};

export const discoverInternalNodeSurfaces = function discoverInternalNodeSurfaces(
  sources,
  owners = internalNodeOwners,
) {
  return discoverInternalRuntimeSurfaces(sources, owners, {
    selector: explicitNodeSelector,
    label: "Node.js",
    runtime: "node",
  });
};

export const discoverInternalPythonSurfaces = function discoverInternalPythonSurfaces(
  sources,
  owners = internalPythonOwners,
) {
  return discoverInternalRuntimeSurfaces(sources, owners, {
    selector: explicitPythonSelector,
    label: "Python",
    runtime: "python3",
  });
};
