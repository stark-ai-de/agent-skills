#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { publicFields, validateCaseSchema } from "./eval-case-schema.mjs";

import { validateVisualEvalCases } from "../lib/visual-assertions.mjs";
import { listArtifacts, walkFiles } from "../lib/visual-artifact-walk.mjs";

const parseArgs = function parseArgs(argv) {
  const args = { caseFile: null, artifactsDir: null };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--case") {
      args.caseFile = requiredValue(argv, i + 1, arg);
      i += 1;
    } else if (arg === "--artifacts-dir") {
      args.artifactsDir = requiredValue(argv, i + 1, arg);
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      fail(`Unknown argument: ${arg}`);
    }
  }

  if (args.artifactsDir && !args.caseFile) {
    fail("--artifacts-dir requires --case so assertions are evaluated against one case");
  }

  return args;
};

const requiredValue = function requiredValue(argv, index, option) {
  const value = argv[index];

  if (!value || value.startsWith("--")) {
    fail(`Missing value for ${option}`);
  }

  return value;
};

const printHelp = function printHelp() {
  console.log(`Usage: node scripts/validation/animated-readme-logo/validate-evals.mjs [--case path] [--artifacts-dir dir]

Validates the fixed v0.5 animated-readme-logo eval-case schema and optional
## Visual Assertions sections.
When --artifacts-dir is supplied, also checks matching generated PNG/SVG artifacts.

Supported assertions:
  - artifact_exists: <glob>
  - png_dimensions: <glob> min_width=<px> min_height=<px>
  - png_nonblank: <glob> [min_size=<bytes>]
  - svg_valid: <glob>
  - svg_contains: <glob> <text>
  - svg_not_contains: <glob> <text>`);
};

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const isWithin = function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);

  return relative === "" || (relative !== ".." && !relative.startsWith(`..${path.sep}`));
};

const resolveSelectedCase = function resolveSelectedCase(value) {
  const lexicalPath = path.resolve(root, value);

  if (!isWithin(casesDir, lexicalPath)) {
    fail("--case must resolve inside skill-evals/animated-readme-logo/cases");
  }

  let canonicalCasesDir;
  let canonicalPath;
  let selectedStat;

  try {
    canonicalCasesDir = fs.realpathSync(casesDir);
    canonicalPath = fs.realpathSync(lexicalPath);
    selectedStat = fs.statSync(canonicalPath);
  } catch {
    fail("--case must name an existing eval case");
  }

  if (!isWithin(canonicalCasesDir, canonicalPath)) {
    fail("--case must not escape skill-evals/animated-readme-logo/cases through a symlink");
  }

  if (path.extname(canonicalPath).toLowerCase() !== ".md" || !selectedStat.isFile()) {
    fail("--case must name a Markdown eval-case file");
  }

  return canonicalPath;
};

const root = process.cwd();
const casesDir = path.join(root, "skill-evals/animated-readme-logo/cases");

const expectedCaseNames = [
  "animated-gif-only.md",
  "app-animation-negative.md",
  "audit-read-only.md",
  "browser-preview-fallback.md",
  "explicit-start-selection.md",
  "export-capability-unavailable.md",
  "export-install-approval.md",
  "expressive-mark-style.md",
  "implicit-selection-no-start.md",
  "lottie-readme-request.md",
  "motion-specification-and-recipe.md",
  "no-initial-asset.md",
  "ordinary-readme-edit-negative.md",
  "portable-agent-host.md",
  "provider-cost-indeterminate-fallback.md",
  "provider-declined-local-fallback.md",
  "provider-preflight-approval-gate.md",
  "provider-unavailable-local-fallback.md",
  "raster-source-transform.md",
  "readme-path-safety.md",
  "required-animation-stack.md",
  "static-svg-logo.md",
  "transparent-logo-requirement.md",
].toSorted();

const negativePublicFieldFixtures = ["Selection", "Write scope and protected originals"];

const args = parseArgs(process.argv.slice(2));
const selectedCase = args.caseFile ? resolveSelectedCase(args.caseFile) : null;

const caseFiles = selectedCase
  ? [selectedCase]
  : walkFiles(casesDir, (file) => file.endsWith(".md")).toSorted();

const schemaErrors = [];

if (!selectedCase) {
  const actualNames = caseFiles
    .map((file) => path.relative(casesDir, file).split(path.sep).join("/"))
    .toSorted();

  if (JSON.stringify(actualNames) !== JSON.stringify(expectedCaseNames)) {
    schemaErrors.push(
      `animated-readme-logo eval case set mismatch\nexpected: ${expectedCaseNames.join(", ")}\nactual: ${actualNames.join(", ")}`,
    );
  }
}

for (const caseFile of caseFiles) {
  schemaErrors.push(...validateCaseSchema(root, caseFile));
}

for (const missingField of negativePublicFieldFixtures) {
  const fixturePath = path.join(
    casesDir,
    `__validator-missing-${missingField.toLowerCase().replaceAll(/[^a-z0-9]+/gu, "-")}.md`,
  );

  const fixture = `# Missing public field

## Should Trigger

Yes.

## Prompt

Exercise the validator.

## Expected Behavior

${publicFields.filter((field) => field !== missingField).join("\n")}
`;

  const expectedError = `${path.relative(root, fixturePath)}: positive case must assert the ${missingField} public field`;

  if (!validateCaseSchema(root, fixturePath, fixture).includes(expectedError)) {
    schemaErrors.push(`validator negative fixture did not reject a missing ${missingField} field`);
  }
}

const artifacts = args.artifactsDir ? listArtifacts(args.artifactsDir, { cwd: root }) : null;

const { assertionCount, errors, visualCaseCount } = validateVisualEvalCases({
  caseFiles,
  artifacts,
  rootDir: root,
});

const allErrors = [...schemaErrors, ...errors];

if (allErrors.length) {
  console.error(allErrors.join("\n"));
  process.exit(1);
}

console.log(`Validated ${caseFiles.length} animated README logo eval case(s).`);

console.log(`Validated ${negativePublicFieldFixtures.length} public-field negative fixture(s).`);

console.log(
  `Validated ${assertionCount} visual assertion(s) across ${visualCaseCount} animated README logo eval case(s).`,
);
