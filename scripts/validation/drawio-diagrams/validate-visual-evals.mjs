#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { validateVisualEvalCases } from "../lib/visual-assertions.mjs";
import { bullets, deterministicRegexError, section } from "../lib/visual-assertion-markdown.mjs";
import { validateSchemaParserRegressions } from "../lib/visual-assertion-markdown-regression.mjs";
import { listArtifacts, validateFixture, walkFiles } from "../lib/visual-artifact-walk.mjs";
import { runVisualAssertionRegressions } from "../lib/visual-assertion-regressions.mjs";

const root = process.cwd();
const casesDir = path.join(root, "skill-evals/drawio-diagrams/cases");
const skillPath = path.join(root, "skills/engineering-workflows/drawio-diagrams/SKILL.md");

const deterministicAssertionKinds = new Set([
  "contains",
  "not_contains",
  "regex",
  "section",
  "path",
]);

const requiredSections = [
  "Prompt",
  "Should Trigger",
  "Expected Behavior",
  "Deterministic Assertions",
];

const CAPABILITY_REQUIREMENTS = [
  ["strict XML preflight", /preflight-drawio-xml\.mjs/iu],
  [
    "Linux-native descriptor boundary",
    /Linux[^\n]{0,160}(?:\/proc\/self\/fd|native draw\.io)|native draw\.io[^\n]{0,160}\/proc\/self\/fd/iu,
  ],
  [
    "version-probed candidate selection",
    /probe-drawio-toolset\.mjs|--version[^\n]{0,160}(?:candidate|draw\.io|probe)|(?:candidate|draw\.io|probe)[^\n]{0,160}--version/iu,
  ],
  [
    "stale/non-executable candidate fallback",
    /(?:stale|non-executable|unavailable)[^\n]{0,180}(?:candidate|DRAWIO_BIN|fallback)|(?:candidate|DRAWIO_BIN)[^\n]{0,180}(?:stale|non-executable|fallback)/iu,
  ],
  ["raw/manual export fallback", /raw[^\n]{0,40}manual(?: export)?|raw export/iu],
  [
    "pinned browser capability",
    /rasterize-themed-svg\.mjs[^\n]{0,180}(?:pinned|absolute)|(?:pinned|absolute)[^\n]{0,180}rasterize-themed-svg\.mjs/iu,
  ],
  [
    "install/setup approval",
    /(?:install|setup)[^\n]{0,160}(?:explicit approval|approval-gated|approval)/iu,
  ],
  [
    "sanitized capability receipt",
    /saniti[sz](?:ed|e)[^\n]{0,120}(?:receipt|path)|(?:receipt|path)[^\n]{0,120}(?:saniti[sz](?:ed|e)|private|temporary)/iu,
  ],
];

const CAPABILITY_CASES = [
  "skill-evals/drawio-diagrams/cases/toolset-native-cli-selection.md",
  "skill-evals/drawio-diagrams/cases/toolset-drawio-bin-fallback.md",
  "skill-evals/drawio-diagrams/cases/toolset-wsl-raw-export-fallback.md",
  "skill-evals/drawio-diagrams/cases/toolset-preflight-install-approval.md",
  "skill-evals/drawio-diagrams/cases/toolset-install-declined-fallback.md",
  "skill-evals/drawio-diagrams/cases/browser-preview-capability-limits.md",
  "skill-evals/drawio-diagrams/cases/sanitized-capability-receipt.md",
  "skill-evals/drawio-diagrams/cases/review-preflight-read-only.md",
];

const CAPABILITY_MARKERS = [
  ["DRAWIO_BIN candidate fallback", /DRAWIO_BIN/iu],
  ["direct WSL Windows candidate", /\/mnt\/c/iu],
  ["native version probe", /--version/iu],
  ["PNG and SVG smoke result", /PNG[\s\S]{0,120}SVG|SVG[\s\S]{0,120}PNG/iu],
  ["browser tri-state", /present[\s\S]{0,120}missing[\s\S]{0,120}indeterminate/iu],
  ["strict preflight", /preflight-drawio-xml\.mjs/iu],
  ["install/setup approval", /install[\s\S]{0,120}approval/iu],
  ["raw/manual fallback", /raw[/-]manual export|direct XML[\s\S]{0,120}fallback/iu],
  ["sanitized receipt", /sanitized[\s\S]{0,120}receipt/iu],
];

const SIDE_EFFECT_CASES = [
  "skill-evals/drawio-diagrams/cases/ambiguous-workflow-selection.md",
  "skill-evals/drawio-diagrams/cases/review-preflight-read-only.md",
];

const ICON_FIDELITY_CASES = new Map([
  [
    "skill-evals/drawio-diagrams/cases/icon-official-logo-preference.md",
    [
      ["official logo priority", /official[\s\S]{0,120}(?:logo|mark|stencil)/iu],
      ["generic queue fallback", /semantic[\s\S]{0,80}(?:queue|fallback|unresolved)/iu],
      ["source artwork preservation", /original[\s\S]{0,120}(?:artwork|brand colors)/iu],
    ],
  ],
  [
    "skill-evals/drawio-diagrams/cases/icon-brand-color-preservation.md",
    [
      ["original colors/artwork", /original[\s\S]{0,120}(?:colors|artwork)/iu],
      ["recolor prohibition", /do not[\s\S]{0,80}(?:recolor|invert|filter|tint)/iu],
      ["neutral contrast surface", /neutral[\s\S]{0,80}(?:chip|background)/iu],
    ],
  ],
  [
    "skill-evals/drawio-diagrams/cases/icon-unresolved-peer-invariance.md",
    [
      ["per-node semantic fallback", /per-node[\s\S]{0,100}(?:semantic )?fallback/iu],
      ["resolved peer invariance", /resolved[\s\S]{0,100}(?:peer|logo)/iu],
      ["original peer artwork", /original[\s\S]{0,100}(?:artwork|colors)/iu],
    ],
  ],
  [
    "skill-evals/drawio-diagrams/cases/icon-explicit-recolor-disclosure.md",
    [
      ["explicit recolor request", /explicit(?:ly)?[\s\S]{0,100}(?:recolor|monochrome)/iu],
      ["source variant disclosure", /source[\s\S]{0,80}variant/iu],
      ["changed color disclosure", /changed[\s\S]{0,80}color/iu],
      ["reason and scope disclosure", /reason[\s\S]{0,100}(?:dark|print)[\s\S]{0,100}scope/iu],
      ["contrast evidence", /contrast[\s\S]{0,80}evidence/iu],
    ],
  ],
  [
    "skill-evals/drawio-diagrams/cases/visual-brand-logo-invariants.md",
    [
      ["byte/color preservation", /original[\s\S]{0,120}(?:colors|bytes)/iu],
      ["unresolved semantic fallback", /semantic[\s\S]{0,100}fallback/iu],
      ["resolved peer protection", /resolved[\s\S]{0,100}(?:peer|logo)/iu],
      ["self-contained export contract", /--require-self-contained-images/iu],
    ],
  ],
]);

const validateReviewWorkflowContract = function validateReviewWorkflowContract() {
  const text = fs.readFileSync(skillPath, "utf-8");
  const reviewStart = text.indexOf("If `review` is selected, use a strict read-only branch");
  const authoringStart = text.indexOf("Author or patch `.drawio` XML");
  const errors = [];

  if (reviewStart === -1) {
    errors.push("drawio-diagrams/SKILL.md: missing strict read-only review branch");

    return errors;
  }

  if (authoringStart === -1 || reviewStart > authoringStart) {
    errors.push("drawio-diagrams/SKILL.md: review branch must precede XML authoring");

    return errors;
  }

  const reviewBranch = String(text.slice(reviewStart, authoringStart));

  for (const marker of [
    "Do not create backups",
    "render, rasterize, export",
    "or fix findings",
    "then return; do not execute the remaining workflow steps",
  ]) {
    if (!reviewBranch.includes(marker)) {
      errors.push(
        `drawio-diagrams/SKILL.md: read-only review branch missing ${JSON.stringify(marker)}`,
      );
    }
  }

  return errors;
};

const validateToolsetCapabilityContract = function validateToolsetCapabilityContract() {
  const text = fs.readFileSync(skillPath, "utf-8");

  const probePath = path.join(
    root,
    "skills/engineering-workflows/drawio-diagrams/scripts/probe-drawio-toolset.mjs",
  );

  const errors = CAPABILITY_REQUIREMENTS.flatMap(([label, pattern]) =>
    pattern.test(text)
      ? []
      : [`drawio-diagrams/SKILL.md: missing toolset capability marker for ${label}`],
  );

  if (fs.existsSync(probePath)) {
    const probeText = fs.readFileSync(probePath, "utf-8");

    for (const name of ["probeDrawioToolset", "probeBrowser", "probeDrawio"]) {
      const declaration = new RegExp(`^export (?:function|const) ${name}\\b`, "mu");

      if (!declaration.test(probeText)) {
        errors.push(`drawio-diagrams: probe helper is missing export ${name}`);
      }
    }

    if (!probeText.includes("--json")) {
      errors.push('drawio-diagrams: probe helper is missing "--json"');
    }
  } else {
    errors.push("drawio-diagrams: missing probe-drawio-toolset.mjs runtime helper");
  }

  return errors;
};

const validateCapabilityEvalCoverage = function validateCapabilityEvalCoverage(files) {
  const relativeNames = new Set(files.map((file) => path.relative(root, file)));

  const errors = CAPABILITY_CASES.flatMap((file) =>
    relativeNames.has(file)
      ? []
      : [`draw.io eval corpus is missing required capability case: ${file}`],
  );

  const corpus = files.map((file) => fs.readFileSync(file, "utf-8")).join("\n");

  for (const [label, pattern] of CAPABILITY_MARKERS) {
    if (!pattern.test(corpus)) {
      errors.push(`draw.io eval corpus is missing ${label} coverage`);
    }
  }

  for (const file of SIDE_EFFECT_CASES) {
    const full = path.join(root, file);

    if (!fs.existsSync(full)) {
      continue;
    }

    const text = fs.readFileSync(full, "utf-8");

    if (
      !/not_contains: (?:preflight completed|install proposal|backup created|staging directory)/iu.test(
        text,
      )
    ) {
      errors.push(`${file}: ambiguous/review case must assert no preflight side effects`);
    }
  }

  return errors;
};

const validateIconFidelityCoverage = function validateIconFidelityCoverage(files) {
  const relativeNames = new Set(files.map((file) => path.relative(root, file)));

  const errors = [];

  for (const [relativeFile, markers] of ICON_FIDELITY_CASES) {
    if (!relativeNames.has(relativeFile)) {
      errors.push(`draw.io eval corpus is missing required icon-fidelity case: ${relativeFile}`);
      continue;
    }

    const text = fs.readFileSync(path.join(root, relativeFile), "utf-8");

    for (const [label, pattern] of markers) {
      if (!pattern.test(text)) {
        errors.push(`${relativeFile}: missing ${label} assertion`);
      }
    }
  }

  return errors;
};

const validateActivationCoverage = function validateActivationCoverage(files) {
  const positives = files.filter((file) => {
    const contents = fs.readFileSync(file, "utf-8");

    return section(contents, "Should Trigger") === "Yes";
  });

  const implicit = positives.filter((file) => {
    const prompt = section(fs.readFileSync(file, "utf-8"), "Prompt");

    return !/\$drawio-diagrams\b/iu.test(prompt);
  });

  const minimumImplicit = 20;

  if (implicit.length < minimumImplicit) {
    throw new Error(
      `draw.io eval activation coverage has ${implicit.length} implicit positive prompts; expected at least ${minimumImplicit}`,
    );
  }

  return { implicit: implicit.length, positives: positives.length };
};

const validateCaseSchema = function validateCaseSchema(caseFile) {
  const relative = path.relative(root, caseFile);
  const text = fs.readFileSync(caseFile, "utf-8");
  const errors = [];

  for (const heading of requiredSections) {
    if (!section(text, heading)) {
      errors.push(`${relative}: missing or empty ## ${heading}`);
    }
  }

  const trigger = section(text, "Should Trigger");

  if (trigger && !/^(?:Yes|No)$/u.test(trigger)) {
    errors.push(`${relative}: ## Should Trigger must be exactly Yes or No`);
  }

  if (bullets(section(text, "Expected Behavior")).length === 0) {
    errors.push(`${relative}: ## Expected Behavior needs at least one bullet`);
  }

  const splitFamily = section(text, "Split Family");

  if (splitFamily && !/^[a-z0-9][a-z0-9-]{0,79}$/u.test(splitFamily)) {
    errors.push(`${relative}: ## Split Family must be a lowercase kebab-case identifier`);
  }

  const deterministic = bullets(section(text, "Deterministic Assertions"));

  if (deterministic.length === 0) {
    errors.push(`${relative}: ## Deterministic Assertions needs at least one bullet`);
  }

  for (const assertion of deterministic) {
    const separator = assertion.indexOf(":");
    const kind = separator === -1 ? assertion : assertion.slice(0, separator).trim();
    const value = separator === -1 ? "" : assertion.slice(separator + 1).trim();

    if (!deterministicAssertionKinds.has(kind) || !value) {
      errors.push(`${relative}: unsupported deterministic assertion: ${assertion}`);
      continue;
    }

    if (kind === "regex") {
      const regexError = deterministicRegexError(value);

      if (regexError) {
        errors.push(
          `${relative}: invalid deterministic regex ${JSON.stringify(value)}: ${regexError}`,
        );
      }
    }
  }

  for (const fixture of [
    ...bullets(section(text, "Fixture")),
    ...bullets(section(text, "Fixtures")),
  ]) {
    validateFixture(fixture, { root, caseFile, errors });
  }

  return errors;
};

const USAGE = `Usage: node scripts/validation/drawio-diagrams/validate-visual-evals.mjs [--case path] [--artifacts-dir dir]

Validates drawio-diagrams eval case schema and optional ## Visual Assertions sections.
When --artifacts-dir is supplied, also checks matching generated .drawio, PNG, and SVG artifacts.

Supported assertions:
  - artifact_exists: <glob>
  - markdown_image: <glob> <relative-target>
  - markdown_link: <glob> <relative-target>
  - png_dimensions: <glob> min_width=<px> min_height=<px>
  - png_nonblank: <glob> [min_size=<bytes>]
  - png_pixels_differ: <left-glob> <right-glob> [min_changed_basis_points=<1-10000>]
  - svg_valid: <glob>
  - svg_theme: <glob> light|dark|adaptive
  - svg_has_flow_animation: <glob>
  - svg_contains: <glob> <text>
  - svg_not_contains: <glob> <text>
  - svg_self_contained_images: <glob>
  - drawio_valid: <glob> [animation_on=1|animation_off=1] [adaptive_colors=1] [min_pages=N] [min_native_stencils=N] [self_contained_svg=1] [uncompressed=1]
  - drawio_embeds_svg_sha256: <glob> <64-lowercase-hex> [cell=stable-id]
  - drawio_graph: <glob> [page=URL-encoded-name] [ids=id,...] [component_ids=id,...] [component_labels=URL-encoded-id:URL-encoded-label,...] [group_ids=id,...] [group_labels=URL-encoded-id:URL-encoded-label,...] [group_memberships=component-id@group-id,...] [exact_components=1] [exact_groups=1] [native_ids=id,...] [edges=source>target,...] [exact_edges=1] [not_edges=source>target,...] [edge_roles=edge-id:role,...] [profile_styles=URL-encoded-cell-id:styleKey:styleValue,...] [links=https://...]
    profile_styles: max 128 mappings; decoded values max 2048 characters without controls; keys: designProfile, shape, dataRole, strokeColor, fillColor, gradientColor, gradientDirection, shadow, glass, arcSize, strokeWidth, fontColor, fontSize, profileRole
  - drawio_self_contained_svg: <glob>`;

const fail = function fail(message) {
  console.error(message);
  process.exit(2);
};

const parseArgs = function parseArgs(argv) {
  const args = { caseFile: null, artifactsDir: null };

  const readPath = (option, index) => {
    const value = argv[index + 1];

    if (!value || value.startsWith("--")) {
      fail(`${option} requires a path`);
    }

    return value;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === "--case") {
      args.caseFile = readPath(arg, i);
      i += 1;
    } else if (arg === "--artifacts-dir") {
      args.artifactsDir = readPath(arg, i);
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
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

const args = parseArgs(process.argv.slice(2));

const caseFiles = args.caseFile
  ? [path.resolve(root, args.caseFile)]
  : walkFiles(casesDir, (file) => file.endsWith(".md")).toSorted();

const schemaErrors = [
  ...validateReviewWorkflowContract(),
  ...validateToolsetCapabilityContract(),
  ...caseFiles.flatMap(validateCaseSchema),
];

if (!args.caseFile) {
  schemaErrors.push(...validateCapabilityEvalCoverage(caseFiles));
}

if (!args.caseFile) {
  schemaErrors.push(...validateIconFidelityCoverage(caseFiles));
}

if (schemaErrors.length) {
  console.error(schemaErrors.join("\n"));
  process.exit(1);
}

const activationCoverage = args.caseFile ? null : validateActivationCoverage(caseFiles);
const artifacts = args.artifactsDir ? listArtifacts(args.artifactsDir, { cwd: root }) : null;

const { assertionCount, errors, visualCaseCount } = validateVisualEvalCases({
  caseFiles,
  artifacts,
  rootDir: root,
});

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

if (!artifacts) {
  validateSchemaParserRegressions();

  for (const option of ["--case", "--artifacts-dir"]) {
    const result = spawnSync(process.execPath, [path.resolve(process.argv[1]), option], {
      cwd: root,
      encoding: "utf-8",
      timeout: 5000,
    });

    if (result.status !== 2) {
      throw new Error(`${option} without a path exited ${result.status}, expected 2`);
    }
  }

  runVisualAssertionRegressions();
}

console.log(
  `Validated ${caseFiles.length} draw.io eval case schema(s) and ${assertionCount} visual assertion(s) across ${visualCaseCount} visual case(s).${activationCoverage ? ` Activation coverage includes ${activationCoverage.implicit}/${activationCoverage.positives} implicit positive prompts.` : ""}`,
);
