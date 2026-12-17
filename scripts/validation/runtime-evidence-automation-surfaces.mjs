import { nodeAutomationOwners } from "./runtime-command-owners.mjs";

const explicitAutomationNode = /\bnode[ \t]+(?=["'$./-]|[A-Za-z0-9_])/u;

const hasNodeQualificationCommands = function hasNodeQualificationCommands(text) {
  return (
    text.includes("node scripts/ssh/build.mjs") &&
    text.includes("node scripts/ssh/test.mjs") &&
    text.includes("node scripts/plugin/sync-agent-plugin.mjs")
  );
};

const checkDeclaredOwners = (sources, findings) => {
  const discoveredPaths = new Set(sources.map(({ relativePath }) => relativePath));

  for (const [relativePath, owner] of nodeAutomationOwners) {
    if (!discoveredPaths.has(relativePath)) {
      findings.push(`${relativePath}: declared runtime owner is missing`);
      continue;
    }

    const source = sources.find((candidate) => candidate.relativePath === relativePath);

    if (!source.text.includes(owner.requiredText)) {
      findings.push(`${relativePath}: declared Node.js contract drifted`);
    }
  }
};

const checkBunPin = ({ relativePath, text }, findings) => {
  const pinsBun =
    /oven-sh\/setup-bun@[0-9a-f]{40}\s+#\s+v\d/u.test(text) &&
    text.includes('bun-version-file: ".bun-version"');

  if (relativePath.startsWith(".github/workflows/") && !pinsBun) {
    findings.push(
      `${relativePath}: Bun-selected execution requires the repository version file setup`,
    );
  }
};

const checkBunAutomation = ({ relativePath, text, hasExplicitNode }, { findings, occurrences }) => {
  if (/\bnpm run\b/u.test(text)) {
    findings.push(`${relativePath}: npm run is no longer current`);
  }

  if (/\bnpx skills@latest\b/u.test(text)) {
    findings.push(`${relativePath}: unpinned npx skills is no longer current`);
  }

  if (hasExplicitNode) {
    findings.push(`${relativePath}: unclassified explicit Node.js automation owner`);
  }

  const usesBun =
    /\bbun[ \t]+(?:--bun|exec)\b/u.test(text) || /\bpnpm[ \t]+(?:run|--filter)\b/u.test(text);

  if (usesBun) {
    occurrences.push({ source: relativePath, surface: "ci:current:bun", runtime: "bun" });
    checkBunPin({ relativePath, text }, findings);
  }
};

const checkAutomation = ({ relativePath, text }, { findings, occurrences }) => {
  if (relativePath === ".github/workflows/ssh-management.yml") {
    if (!hasNodeQualificationCommands(text)) {
      findings.push(`${relativePath}: SSH qualification must invoke its Node owners explicitly`);
    }

    occurrences.push({ source: relativePath, surface: "ci:ssh:node", runtime: "node" });

    return;
  }

  const nodeOwner = nodeAutomationOwners.get(relativePath);
  const hasExplicitNode = explicitAutomationNode.test(text);

  if (nodeOwner) {
    if (hasExplicitNode) {
      occurrences.push({
        source: relativePath,
        surface: nodeOwner.surface,
        runtime: "node",
      });
    } else {
      findings.push(`${relativePath}: declared Node.js owner must select Node explicitly`);
    }

    return;
  }

  checkBunAutomation({ relativePath, text, hasExplicitNode }, { findings, occurrences });
};

export const discoverAutomationSurfaces = (sources) => {
  const findings = [];
  const occurrences = [];

  checkDeclaredOwners(sources, findings);

  for (const source of sources) {
    checkAutomation(source, { findings, occurrences });
  }

  return { errors: findings, occurrences };
};
