import { runtimeAlignmentErrors } from "../lib/runtime-selection.mjs";
import { productRootCommands } from "./runtime-command-owners.mjs";

const checkChangedOwners = (
  { packageJson, sitePackageJson, discoverPackageScriptSurfaces, winnerContradictionErrors },
  findings,
) => {
  for (const name of productRootCommands.keys()) {
    const changed = discoverPackageScriptSurfaces(
      { ...packageJson.scripts, [name]: "bun --bun scripts/catalog/validate-skills.mjs" },
      sitePackageJson.scripts,
    );

    if (!changed.errors.some((error) => error.startsWith(`${name}:`))) {
      findings.push(`${name}: changing the owning command must fail`);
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
};

const checkInternalOwners = (
  { discoverInternalNodeSurfaces, discoverInternalPythonSurfaces },
  findings,
) => {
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
};

const checkAutomationOwner = ({ discoverAutomationSurfaces }, findings) => {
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
};

const checkChangedWinners = (
  { matrix, packageDiscovery, packageJson, sitePackageJson, discoverPackageScriptSurfaces },
  findings,
) => {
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
};

const checkNestedNode = (
  { matrix, packageJson, sitePackageJson, discoverPackageScriptSurfaces },
  findings,
) => {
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
};

const checkDelegation = (
  { matrix, packageJson, sitePackageJson, discoverPackageScriptSurfaces },
  findings,
) => {
  for (const command of [
    'bun exec "bash -c unknown-command"',
    'bun exec "python3 -c unknown-command"',
    'bun exec "pnpm run nonexistent-runtime-fixture"',
    `bun exec "\${RUNTIME} scripts/catalog/validate-skills.mjs"`,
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
};

export const negativeFixtureErrors = (context) => {
  const findings = [];

  checkChangedOwners(context, findings);
  checkInternalOwners(context, findings);
  checkAutomationOwner(context, findings);
  checkChangedWinners(context, findings);
  checkNestedNode(context, findings);
  checkDelegation(context, findings);

  return findings;
};
