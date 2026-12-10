import fs from "node:fs";
import path from "node:path";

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

export const validateReviewWorkflowContract = function validateReviewWorkflowContract(skillPath) {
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

export const validateToolsetCapabilityContract = function validateToolsetCapabilityContract(
  root,
  skillPath,
) {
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

export const validateCapabilityEvalCoverage = function validateCapabilityEvalCoverage(root, files) {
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
