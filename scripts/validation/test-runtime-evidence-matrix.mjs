import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { packageCommandRuntimes, runtimeAlignmentErrors } from "../lib/runtime-selection.mjs";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const errors = [];
const nativeRootScripts = new Set(["format", "format:check", "lint", "lint:fix"]);
const productRootCommands = new Map([
  [
    "package:focus-plugin",
    { command: "node scripts/plugin/package-focus-plugin.mjs", surface: "package:root:focus-node" },
  ],
  [
    "validate:focus-plugin",
    {
      command: "node --test scripts/validation/test-focus-plugin.mjs",
      surface: "package:root:focus-node",
    },
  ],
  [
    "validate:focus-mcp",
    {
      command:
        "pnpm --filter @stark-ai/bionic-reading run build && pnpm --filter @stark-ai/focus-mcp run build && pnpm --filter @stark-ai/focus-mcp run typecheck && pnpm --filter @stark-ai/focus-mcp run test && pnpm --filter @stark-ai/focus-mcp run test:pack",
      surface: "package:root:pnpm-orchestration",
    },
  ],
  [
    "validate:bionic-reading",
    {
      command:
        "pnpm --filter @stark-ai/bionic-reading run typecheck && pnpm --filter @stark-ai/bionic-reading run test && pnpm --filter @stark-ai/bionic-reading run test:pack",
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
const internalNodeOwners = new Map([
  ["scripts/quality/oxlint.mjs", "internal:shared-quality:node-cli"],
  ["scripts/quality/contract.test.mjs", "internal:shared-quality:node-cli"],
  ["scripts/quality/usability-fixture.mjs", "internal:shared-quality:node-cli"],
  ["scripts/quality/adoption-fixture.mjs", "internal:shared-quality:node-cli"],
  [
    "scripts/validation/architecture-compass/portless-guide.test.mjs",
    "internal:portless-guide:node-fixtures",
  ],
  [
    "scripts/validation/architecture-compass/qualify-portless-guide.mjs",
    "internal:portless-guide:node-fixtures",
  ],
  ["scripts/repo/validate-scripts.mjs", "internal:validate-scripts:syntax-check"],
  [
    "scripts/validation/drawio-diagrams/validate-fixtures.mjs",
    "internal:validate-drawio:node-children",
  ],
]);
const internalPythonOwners = new Map([
  ["scripts/validation/lib/visual-assertions.mjs", "internal:visual-validators:python"],
  [
    "scripts/validation/skillopt-setup/validate-setup.mjs",
    "internal:skillopt-qualification:python",
  ],
  ["scripts/validation/jev-capability-advisor/validate.mjs", "internal:validate-jev:python"],
  ["scripts/validation/drawio-diagrams/validate-fixtures.mjs", "internal:visual-validators:python"],
  [
    "scripts/validation/animated-readme-logo/validate-runtime.mjs",
    "internal:visual-validators:python",
  ],
  ["scripts/validation/lib/visual-assertion-regressions.mjs", "internal:visual-validators:python"],
]);
const explicitPythonSelector =
  /\b(?:spawnSync|spawn|execFileSync|execFile|run)\s*\(\s*["']python3?["']/s;
const nodeAutomationOwners = new Map([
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
const explicitNodeSelector =
  /\b(?:spawnSync|spawn|execFileSync|execFile|check|resolveCommandPath)\s*\(\s*["']node["']/s;
const explicitAutomationNode = /\bnode[ \t]+(?=["'$./-]|[A-Za-z0-9_])/;

function read(relativePath) {
  return fs.readFileSync(path.join(repositoryRoot, relativePath), "utf8");
}

function readJson(relativePath) {
  return JSON.parse(read(relativePath));
}

function requireCondition(condition, message) {
  if (!condition) errors.push(message);
}

function walkRelativeFiles(relativeDirectory, predicate) {
  const files = [];
  const start = path.join(repositoryRoot, relativeDirectory);
  if (!fs.existsSync(start)) return files;

  function visit(directory) {
    for (const entry of fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name))) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(absolutePath);
      } else if (entry.isFile()) {
        const relativePath = path.relative(repositoryRoot, absolutePath).split(path.sep).join("/");
        if (predicate(relativePath)) files.push(relativePath);
      }
    }
  }

  visit(start);
  return files;
}

function automationSources() {
  const workflows = walkRelativeFiles(".github/workflows", (relativePath) =>
    /\.ya?ml$/.test(relativePath),
  );
  const actions = walkRelativeFiles(".github/actions", (relativePath) =>
    /\/action\.ya?ml$/.test(relativePath),
  );
  return [...workflows, ...actions]
    .sort()
    .map((relativePath) => ({ relativePath, text: read(relativePath) }));
}

function scriptSources() {
  return walkRelativeFiles("scripts", (relativePath) => relativePath.endsWith(".mjs")).map(
    (relativePath) => ({ relativePath, text: read(relativePath) }),
  );
}

/** Classify root and site package scripts against their declared runtime surfaces. */
function discoverPackageScriptSurfaces(rootScripts, siteScripts) {
  const findings = [];
  const occurrences = [];

  for (const [name, owner] of productRootCommands) {
    if (rootScripts[name] !== owner.command) {
      findings.push(`${name}: product tooling must preserve its declared command`);
    }
  }

  for (const name of nativeRootScripts) {
    if (typeof rootScripts[name] !== "string" || !/^(?:oxfmt|oxlint)\b/.test(rootScripts[name])) {
      findings.push(`${name}: native Oxc command drifted`);
    }
  }
  if (!/^node\b/.test(rootScripts["validate:memory-curators"] ?? "")) {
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

  for (const [name, command] of Object.entries(rootScripts)) {
    let surface;
    if (/^(?:oxfmt|oxlint)\b/.test(command)) {
      surface = "package:root:native-oxc";
    } else if (productRootCommands.get(name)?.command === command) {
      surface = productRootCommands.get(name).surface;
    } else if (name === "validate:memory-curators" && /^node\b/.test(command)) {
      surface = "package:root:validate-memory-curators";
    } else if (name === "validate:karakeep:python" && /^python3 -B -m unittest\b/.test(command)) {
      surface = "package:root:karakeep-python";
    } else if (
      name === "validate:metadata-mcp" &&
      command === "node --test packages/skill-metadata-mcp/test/*.test.mjs"
    ) {
      surface = "package:root:metadata-mcp-node";
    } else if (name === "validate:visual-reports" && /^node\b/.test(command)) {
      surface = "package:root:visual-reports-node";
    } else if (name === "validate:review-fix-swarm" && /^node\b/.test(command)) {
      surface = "package:root:review-fix-swarm-node";
    } else if (name === "validate:karakeep:node" && /^node\b/.test(command)) {
      surface = "package:root:karakeep-node";
    } else if (["build:ssh", "test:ssh"].includes(name) && /^node\b/.test(command)) {
      surface = "package:root:ssh-node";
    } else if (
      ["validate:site", "qualify:shadcn-lint", "validate:ssh"].includes(name) &&
      /^pnpm\b/.test(command)
    ) {
      surface = "package:root:pnpm-orchestration";
    } else if (/^(?:bun --bun\b|bun exec ")/.test(command)) {
      surface = "package:root:bun-default";
    } else {
      findings.push(`package.json#scripts.${name}: unclassified runtime command: ${command}`);
    }
    if (surface) {
      const source = `package.json#scripts.${name}`;
      try {
        const runtimes =
          surface === "package:root:pnpm-orchestration"
            ? ["pnpm"]
            : packageCommandRuntimes(command, rootScripts);
        for (const runtime of runtimes) occurrences.push({ source, surface, runtime });
      } catch (error) {
        findings.push(`${source}: ${error.message}`);
      }
    }
  }

  for (const [name, command] of Object.entries(siteScripts)) {
    if (!/^(?:bun --bun\b|bun exec ")/.test(command)) {
      findings.push(`site/package.json#scripts.${name}: site tooling must select Bun`);
    } else {
      const source = `site/package.json#scripts.${name}`;
      try {
        for (const runtime of packageCommandRuntimes(command, siteScripts)) {
          occurrences.push({ source, surface: "package:site:bun", runtime });
        }
      } catch (error) {
        findings.push(`${source}: ${error.message}`);
      }
    }
  }

  return { errors: findings, occurrences };
}

function discoverAutomationSurfaces(sources) {
  const findings = [];
  const occurrences = [];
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

  for (const { relativePath, text } of sources) {
    if (relativePath === ".github/workflows/ssh-management.yml") {
      if (!hasNodeQualificationCommands(text))
        findings.push(`${relativePath}: SSH qualification must invoke its Node owners explicitly`);
      occurrences.push({ source: relativePath, surface: "ci:ssh:node", runtime: "node" });
      continue;
    }
    const nodeOwner = nodeAutomationOwners.get(relativePath);
    const hasExplicitNode = explicitAutomationNode.test(text);
    const hasBunCommand = /\bbun[ \t]+(?:--bun|exec)\b/.test(text);
    const hasPnpmExecution = /\bpnpm[ \t]+(?:run|--filter)\b/.test(text);

    if (nodeOwner) {
      if (!hasExplicitNode) {
        findings.push(`${relativePath}: declared Node.js owner must select Node explicitly`);
      } else {
        occurrences.push({
          source: relativePath,
          surface: nodeOwner.surface,
          runtime: "node",
        });
      }
      continue;
    }

    if (/\bnpm run\b/.test(text)) findings.push(`${relativePath}: npm run is no longer current`);
    if (/\bnpx skills@latest\b/.test(text)) {
      findings.push(`${relativePath}: unpinned npx skills is no longer current`);
    }
    if (hasExplicitNode) {
      findings.push(`${relativePath}: unclassified explicit Node.js automation owner`);
    }
    if (hasBunCommand || hasPnpmExecution) {
      occurrences.push({ source: relativePath, surface: "ci:current:bun", runtime: "bun" });
    }
    if (relativePath.startsWith(".github/workflows/") && (hasBunCommand || hasPnpmExecution)) {
      if (
        !text.includes("oven-sh/setup-bun@v2") ||
        !text.includes('bun-version-file: ".bun-version"')
      ) {
        findings.push(
          `${relativePath}: Bun-selected execution requires the repository version file setup`,
        );
      }
    }
  }

  return { errors: findings, occurrences };
}
function hasNodeQualificationCommands(text) {
  return (
    text.includes("node scripts/ssh/build.mjs") &&
    text.includes("node scripts/ssh/test.mjs") &&
    text.includes("node scripts/plugin/sync-agent-plugin.mjs")
  );
}

function discoverInternalNodeSurfaces(sources, owners = internalNodeOwners) {
  return discoverInternalRuntimeSurfaces(sources, owners, explicitNodeSelector, "Node.js", "node");
}

function discoverInternalPythonSurfaces(sources, owners = internalPythonOwners) {
  return discoverInternalRuntimeSurfaces(
    sources,
    owners,
    explicitPythonSelector,
    "Python",
    "python3",
  );
}

function discoverInternalRuntimeSurfaces(sources, owners, selector, label, runtime) {
  const findings = [];
  const occurrences = [];
  const matchedOwners = new Set();

  for (const { relativePath, text } of sources) {
    if (!selector.test(text)) continue;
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
}

function winnerContradictionErrors(boundary) {
  const winner = (boundary.candidates ?? []).find((candidate) => candidate.id === boundary.winner);
  const signals = Object.values(winner?.signals ?? {});
  return signals.length > 0 && signals.every((value) => value === "fail")
    ? [`${boundary.id}/${boundary.winner}: winner cannot have only failing signals`]
    : [];
}

function negativeFixtureErrors() {
  const findings = [];
  for (const name of productRootCommands.keys()) {
    const changed = discoverPackageScriptSurfaces(
      { ...packageJson.scripts, [name]: "bun --bun scripts/catalog/validate-skills.mjs" },
      sitePackageJson.scripts,
    );
    if (!changed.errors.some((error) => error.startsWith(`${name}:`))) {
      findings.push(
        `${name}: changing the product runtime or dropping its owning command must fail`,
      );
    }
  }
  const allFailBoundary = {
    id: "all-fail-fixture",
    winner: "bun",
    candidates: [{ id: "bun", signals: { local: "fail", hosted: "fail" } }],
  };
  if (winnerContradictionErrors(allFailBoundary).length === 0) {
    findings.push("all-fail winner fixture must be rejected");
  }

  const syntheticNodeCall = ["spawnSync(", JSON.stringify("node"), ", [])"].join("");
  const unknownNodeOwner = discoverInternalNodeSurfaces(
    [{ relativePath: "scripts/validation/new-runtime-owner.mjs", text: syntheticNodeCall }],
    new Map(),
  );
  if (
    !unknownNodeOwner.errors.some((error) =>
      error.includes("unclassified explicit Node.js script owner"),
    )
  ) {
    findings.push("unregistered explicit Node.js script fixture must be rejected");
  }

  const syntheticPythonCall = ["spawnSync(", JSON.stringify("python3"), ", [])"].join("");
  const unknownPythonOwner = discoverInternalPythonSurfaces(
    [{ relativePath: "scripts/validation/new-python-owner.mjs", text: syntheticPythonCall }],
    new Map(),
  );
  if (
    !unknownPythonOwner.errors.some((error) =>
      error.includes("unclassified explicit Python script owner"),
    )
  ) {
    findings.push("unregistered explicit Python script fixture must be rejected");
  }
  const knownPythonOwner = discoverInternalPythonSurfaces(
    [{ relativePath: "fixture.mjs", text: syntheticPythonCall }],
    new Map([["fixture.mjs", "fixture:python"]]),
  );
  if (knownPythonOwner.errors.length || knownPythonOwner.occurrences[0]?.runtime !== "python3") {
    findings.push("registered Python script fixture must preserve its runtime");
  }
  const processExecPathOnly = discoverInternalNodeSurfaces(
    [
      {
        relativePath: "scripts/validation/process-exec-path.mjs",
        text: 'import fs from "node:fs"; spawnSync(process.execPath, ["fixture.mjs"]);',
      },
    ],
    new Map(),
  );
  if (processExecPathOnly.errors.length > 0 || processExecPathOnly.occurrences.length > 0) {
    findings.push(
      "node: imports and process.execPath must not create explicit Node-owner surfaces",
    );
  }

  const unknownAutomationOwner = discoverAutomationSurfaces([
    {
      relativePath: ".github/workflows/new-runtime.yml",
      text: "jobs:\n  test:\n    steps:\n      - run: node scripts/new-runtime.mjs\n",
    },
  ]);
  if (
    !unknownAutomationOwner.errors.some((error) =>
      error.includes("unclassified explicit Node.js automation owner"),
    )
  ) {
    findings.push("unregistered explicit Node.js automation fixture must be rejected");
  }

  const changedWinner = structuredClone(matrix.boundaries);
  const rootOwner = changedWinner.find((boundary) => boundary.id === "root-javascript-tooling");
  rootOwner.winner = "node";
  rootOwner.fallbackOrder = ["node", "bun"];
  if (
    !runtimeAlignmentErrors(changedWinner, packageDiscovery.occurrences).some((error) =>
      error.includes("selected runtime bun disagrees with root-javascript-tooling winner node"),
    )
  ) {
    findings.push("a matrix winner change without a command change must be rejected");
  }

  const mixedKarakeep = discoverPackageScriptSurfaces(
    {
      ...packageJson.scripts,
      "validate:karakeep:python": `${packageJson.scripts["validate:karakeep:python"]} && ${packageJson.scripts["validate:karakeep:node"]}`,
    },
    sitePackageJson.scripts,
  );
  if (
    !runtimeAlignmentErrors(matrix.boundaries, mixedKarakeep.occurrences).some((error) =>
      error.includes("selected runtime node disagrees with karakeep-helper-python winner python3"),
    )
  ) {
    findings.push("a Node helper hidden inside the Python gate must be rejected");
  }

  const nodeCommand = "node scripts/catalog/validate-skills.mjs";
  const nestedNodeExpression = `bun exec ${JSON.stringify(nodeCommand)}`;
  const driftedCommands = [
    `bun --bun exec ${JSON.stringify(nodeCommand)}`,
    `bun exec ${JSON.stringify(nodeCommand)}`,
    `bun exec ${JSON.stringify(`LOG_LEVEL=debug bun --bun scripts/catalog/list-skills.mjs && ${nodeCommand}`)}`,
    `bun exec ${JSON.stringify(nestedNodeExpression)}`,
    `bun --bun scripts/catalog/list-skills.mjs; ${nodeCommand}`,
  ];
  for (const command of driftedCommands) {
    const discovery = discoverPackageScriptSurfaces(
      { ...packageJson.scripts, "validate:skills": command },
      sitePackageJson.scripts,
    );
    if (
      !runtimeAlignmentErrors(matrix.boundaries, discovery.occurrences).some((error) =>
        error.includes("selected runtime node disagrees with root-javascript-tooling winner bun"),
      )
    ) {
      findings.push(`a Node child hidden inside a Bun command must be rejected: ${command}`);
    }
  }

  for (const command of [
    'bun exec "bash -c unknown-command"',
    'bun exec "python3 -c unknown-command"',
    'bun exec "pnpm run nonexistent-runtime-fixture"',
    'bun exec "${RUNTIME} scripts/catalog/validate-skills.mjs"',
  ]) {
    const discovery = discoverPackageScriptSurfaces(
      { ...packageJson.scripts, "validate:skills": command },
      sitePackageJson.scripts,
    );
    if (
      !discovery.errors.some((error) => error.startsWith("package.json#scripts.validate:skills:"))
    ) {
      findings.push(`an unclassified composed command must be rejected: ${command}`);
    }
  }

  // Nested pnpm scripts retain their runtime owner, including the aggregate's Node fallback.
  const delegation = discoverPackageScriptSurfaces(
    { ...packageJson.scripts, "validate:skills": 'bun exec "pnpm run validate:memory-curators"' },
    sitePackageJson.scripts,
  );
  findings.push(
    ...delegation.errors,
    ...runtimeAlignmentErrors(matrix.boundaries, delegation.occurrences),
  );

  return findings;
}

const matrix = readJson("docs/runtime-evidence-matrix.json");
const packageJson = readJson("package.json");
const sitePackageJson = readJson("site/package.json");
const pluginSource = readJson("plugins/stark-ai-developer.source.json");

requireCondition(matrix.schemaVersion === 1, "matrix schemaVersion must equal 1");
requireCondition(matrix.advisory === true, "matrix must remain advisory");
requireCondition(
  JSON.stringify(matrix.signalValues) ===
    JSON.stringify(["pass", "fail", "unknown", "not-applicable"]),
  "matrix signalValues must preserve the supported advisory vocabulary",
);
requireCondition(
  Array.isArray(matrix.boundaries) && matrix.boundaries.length > 0,
  "matrix must define boundaries",
);

const allowedSignals = new Set(matrix.signalValues ?? []);
const seenBoundaryIds = new Set();
const seenSurfaces = new Map();

for (const boundary of matrix.boundaries ?? []) {
  requireCondition(
    typeof boundary.id === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(boundary.id),
    "each boundary must have a lower-kebab id",
  );
  requireCondition(!seenBoundaryIds.has(boundary.id), `duplicate boundary id: ${boundary.id}`);
  seenBoundaryIds.add(boundary.id);

  requireCondition(
    Array.isArray(boundary.surfaces) && boundary.surfaces.length > 0,
    `${boundary.id}: surfaces must be non-empty`,
  );
  for (const surface of boundary.surfaces ?? []) {
    requireCondition(
      typeof surface === "string" && surface.length > 0,
      `${boundary.id}: surface must be a non-empty string`,
    );
    if (seenSurfaces.has(surface)) {
      errors.push(`${surface}: classified by both ${seenSurfaces.get(surface)} and ${boundary.id}`);
    } else {
      seenSurfaces.set(surface, boundary.id);
    }
  }

  requireCondition(
    Array.isArray(boundary.candidates) && boundary.candidates.length > 0,
    `${boundary.id}: candidates must be non-empty`,
  );
  const candidateIds = new Set();
  for (const candidate of boundary.candidates ?? []) {
    requireCondition(
      typeof candidate.id === "string" && candidate.id.length > 0,
      `${boundary.id}: candidate id must be non-empty`,
    );
    requireCondition(
      !candidateIds.has(candidate.id),
      `${boundary.id}: duplicate candidate ${candidate.id}`,
    );
    candidateIds.add(candidate.id);
    const signalEntries = Object.entries(candidate.signals ?? {});
    requireCondition(signalEntries.length > 0, `${boundary.id}/${candidate.id}: signals required`);
    for (const [signal, value] of signalEntries) {
      requireCondition(signal.length > 0, `${boundary.id}/${candidate.id}: signal name required`);
      requireCondition(
        allowedSignals.has(value),
        `${boundary.id}/${candidate.id}/${signal}: unsupported signal ${value}`,
      );
    }
  }

  requireCondition(
    candidateIds.has(boundary.winner),
    `${boundary.id}: winner must identify a declared candidate`,
  );
  errors.push(...winnerContradictionErrors(boundary));
  requireCondition(
    Array.isArray(boundary.evidenceRefs) &&
      boundary.evidenceRefs.length > 0 &&
      boundary.evidenceRefs.every((entry) => typeof entry === "string" && entry.length > 0),
    `${boundary.id}: evidenceRefs must be non-empty`,
  );
  requireCondition(
    typeof boundary.rationale === "string" && boundary.rationale.length > 0,
    `${boundary.id}: rationale required`,
  );
  requireCondition(
    typeof boundary.revisit === "string" && boundary.revisit.length > 0,
    `${boundary.id}: revisit trigger required`,
  );
  requireCondition(
    Array.isArray(boundary.fallbackOrder) &&
      boundary.fallbackOrder.length > 0 &&
      boundary.fallbackOrder[0] === boundary.winner &&
      boundary.fallbackOrder.every((candidate) => candidateIds.has(candidate)),
    `${boundary.id}: fallbackOrder must start with the winner and use declared candidates`,
  );
}

const packageDiscovery = discoverPackageScriptSurfaces(
  packageJson.scripts ?? {},
  sitePackageJson.scripts ?? {},
);
const automationDiscovery = discoverAutomationSurfaces(automationSources());
const internalNodeDiscovery = discoverInternalNodeSurfaces(scriptSources());
const internalPythonDiscovery = discoverInternalPythonSurfaces(scriptSources());
errors.push(
  ...packageDiscovery.errors,
  ...automationDiscovery.errors,
  ...internalNodeDiscovery.errors,
  ...internalPythonDiscovery.errors,
);

const surfaceOccurrences = [
  ...packageDiscovery.occurrences,
  ...automationDiscovery.occurrences,
  ...internalNodeDiscovery.occurrences,
  ...internalPythonDiscovery.occurrences,
];
if (
  read("scripts/repo/smoke-install.mjs").includes('"dlx", "skills@1.5.23"') &&
  read(".github/workflows/validate.yml").includes("pnpm dlx skills@1.5.23 add ./skills --list")
) {
  surfaceOccurrences.push({
    source: "scripts/repo/smoke-install.mjs + .github/workflows/validate.yml",
    surface: "transient:skills-cli:pnpm-dlx",
    runtime: "pnpm-dlx",
  });
}
surfaceOccurrences.push({
  source: "package.json + site/package.json",
  surface: "deployable:bun-server-artifact",
  runtime: "not-applicable",
});

const requiredSurfaces = new Set(surfaceOccurrences.map(({ surface }) => surface));
const drawioOccurrences = surfaceOccurrences.filter(
  ({ surface }) => surface === "internal:validate-drawio:node-children",
);
requireCondition(
  drawioOccurrences.length === 1,
  "Draw.io explicit Node.js ownership must be discovered exactly once",
);
requireCondition(
  requiredSurfaces.size === 27,
  `current runtime-selection inventory must discover 27 surfaces, found ${requiredSurfaces.size}`,
);
requireCondition(
  seenSurfaces.size === requiredSurfaces.size &&
    [...requiredSurfaces].every((surface) => seenSurfaces.has(surface)),
  "matrix surfaces must equal the complete current runtime-selection inventory",
);
requireCondition(
  matrix.boundaries?.length === 25,
  `current runtime evidence matrix must define 25 boundaries, found ${matrix.boundaries?.length ?? 0}`,
);
errors.push(...runtimeAlignmentErrors(matrix.boundaries ?? [], surfaceOccurrences));
errors.push(...negativeFixtureErrors());

requireCondition(
  packageJson.packageManager === `pnpm@${matrix.toolchain.pnpm}`,
  "packageManager must match matrix.toolchain.pnpm",
);
requireCondition(
  packageJson.engines?.node === `>=${matrix.toolchain.node}`,
  "engines.node must match matrix.toolchain.node",
);
requireCondition(
  packageJson.engines?.bun === `>=${matrix.toolchain.bun}`,
  "engines.bun must match matrix.toolchain.bun",
);
requireCondition(read(".node-version").trim() === matrix.toolchain.node, ".node-version drifted");
requireCondition(read(".bun-version").trim() === matrix.toolchain.bun, ".bun-version drifted");
requireCondition(
  pluginSource.build.nodeVersion === matrix.toolchain.node &&
    pluginSource.build.bunVersion === matrix.toolchain.bun &&
    pluginSource.build.pnpmVersion === matrix.toolchain.pnpm,
  "release descriptor toolchain must match the matrix",
);

const bunfig = read("bunfig.toml");
requireCondition(/^env = false$/m.test(bunfig), "bunfig.toml must disable environment loading");
requireCondition(
  /^\[install\]\nauto = "disable"$/m.test(bunfig),
  "bunfig.toml must disable automatic installation",
);

for (const forbiddenLock of [
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
]) {
  requireCondition(
    !fs.existsSync(path.join(repositoryRoot, forbiddenLock)),
    `${forbiddenLock} is forbidden`,
  );
}
requireCondition(
  fs.existsSync(path.join(repositoryRoot, "pnpm-lock.yaml")),
  "pnpm-lock.yaml is required",
);

requireCondition(
  packageJson.scripts.validate.includes("pnpm run validate:runtime-matrix"),
  "validate aggregate must own validate:runtime-matrix",
);

const expectedSiteScripts = {
  build:
    'bun exec "bun --bun scripts/test-site-build.mjs && bun --bun scripts/test-jev-benchmarks.mjs && bun --bun astro build && bun --bun scripts/validate-seo.mjs"',
  dev: "bun --bun astro dev",
  preview: "bun --bun astro preview",
  "validate:seo": "bun --bun scripts/validate-seo.mjs",
};
requireCondition(
  JSON.stringify(sitePackageJson.scripts) === JSON.stringify(expectedSiteScripts),
  "site package scripts must match the Bun-selected Astro boundary",
);
requireCondition(
  sitePackageJson.dependencies?.astro === "^7.4.7",
  "site Astro floor must equal ^7.4.7",
);

const lockfile = read("pnpm-lock.yaml");
requireCondition(lockfile.includes("astro@7.4.7"), "pnpm lockfile must resolve Astro 7.4.7");
requireCondition(lockfile.includes("vite@8.3.6"), "pnpm lockfile must resolve Vite 8.3.6");

const smokeInstall = read("scripts/repo/smoke-install.mjs");
requireCondition(
  smokeInstall.includes('"dlx", "skills@1.5.23"'),
  "smoke install must use pnpm dlx skills@1.5.23",
);
requireCondition(
  read(".github/workflows/validate.yml").includes("pnpm dlx skills@1.5.23 add ./skills --list"),
  "hosted public-skill listing must use the pinned pnpm transient boundary",
);

if (errors.length > 0) {
  console.error("Runtime evidence matrix validation failed:");
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log(
    `Runtime evidence matrix passed (${matrix.boundaries.length} boundaries, ${requiredSurfaces.size} discovered surfaces; unknown signals remain advisory).`,
  );
}
