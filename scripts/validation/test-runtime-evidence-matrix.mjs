import { runtimeAlignmentErrors } from "../lib/runtime-selection.mjs";

import { discoverAutomationSurfaces } from "./runtime-evidence-automation-surfaces.mjs";
import {
  discoverInternalNodeSurfaces,
  discoverInternalPythonSurfaces,
} from "./runtime-evidence-internal-surfaces.mjs";
import { discoverPackageScriptSurfaces } from "./runtime-evidence-package-surfaces.mjs";
import { automationSources, read, readJson, scriptSources } from "./runtime-evidence-sources.mjs";
import { negativeFixtureErrors } from "./runtime-evidence-negative-cases.mjs";

import { checkInstallToolchain, checkReleaseToolchain } from "./runtime-evidence-toolchain.mjs";

const errors = [];

const requireCondition = (condition, message) => {
  if (!condition) {
    errors.push(message);
  }
};

const isString = (value) => Object(value) !== value && String(value) === value;

const winnerContradictionErrors = (boundary) => {
  const winner = (boundary.candidates ?? []).find((candidate) => candidate.id === boundary.winner);
  const signals = Object.values(winner?.signals ?? {});

  return signals.length > 0 && signals.every((value) => value === "fail")
    ? [`${boundary.id}/${boundary.winner}: winner cannot have only failing signals`]
    : [];
};

const matrix = readJson("docs/runtime-evidence-matrix.json");
const packageJson = readJson("package.json");
const sitePackageJson = readJson("site/package.json");
const pluginSource = readJson("plugin-sources/stark-ai-developer/source.json");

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

const allowedSignals = new Set(matrix.signalValues);
const seenBoundaryIds = new Set();
const seenSurfaces = new Map();

for (const boundary of matrix.boundaries ?? []) {
  requireCondition(
    isString(boundary.id) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(boundary.id),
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
      isString(surface) && surface.length > 0,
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
      isString(candidate.id) && candidate.id.length > 0,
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
      boundary.evidenceRefs.every((entry) => isString(entry) && entry.length > 0),
    `${boundary.id}: evidenceRefs must be non-empty`,
  );
  requireCondition(
    isString(boundary.rationale) && boundary.rationale.length > 0,
    `${boundary.id}: rationale required`,
  );
  requireCondition(
    isString(boundary.revisit) && boundary.revisit.length > 0,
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
  requiredSurfaces.size === 29,
  `current runtime-selection inventory must discover 29 surfaces, found ${requiredSurfaces.size}`,
);

requireCondition(
  seenSurfaces.size === requiredSurfaces.size &&
    [...requiredSurfaces].every((surface) => seenSurfaces.has(surface)),
  "matrix surfaces must equal the complete current runtime-selection inventory",
);

requireCondition(
  matrix.boundaries?.length === 26,
  `current runtime evidence matrix must define 26 boundaries, found ${matrix.boundaries?.length ?? 0}`,
);

errors.push(
  ...runtimeAlignmentErrors(matrix.boundaries ?? [], surfaceOccurrences),
  ...negativeFixtureErrors({
    matrix,
    packageDiscovery,
    packageJson,
    sitePackageJson,
    discoverPackageScriptSurfaces,
    discoverInternalNodeSurfaces,
    discoverInternalPythonSurfaces,
    discoverAutomationSurfaces,
    winnerContradictionErrors,
  }),
);

checkReleaseToolchain({ packageJson, matrix, pluginSource }, requireCondition);

checkInstallToolchain({ sitePackageJson }, requireCondition);

if (errors.length > 0) {
  console.error("Runtime evidence matrix validation failed:");

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exitCode = 1;
} else {
  console.log(
    `Runtime evidence matrix passed (${matrix.boundaries.length} boundaries, ${requiredSurfaces.size} discovered surfaces; unknown signals remain advisory).`,
  );
}
