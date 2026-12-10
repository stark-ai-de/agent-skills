// Consumer paths belong here; reusable rules and thresholds belong upstream.
export const sourceRoots = [
  ".github",
  "api",
  "docs/listing/openai/review-video",
  "scripts",
  "packages",
  "site",
  "skills",
  "incubator",
  "skill-evals",
  ".dependency-cruiser.mjs",
  "code-quality.config.mjs",
  "knip.config.mjs",
  "oxlint.config.mjs",
  "oxfmt.config.mjs",
];

export const typeAwareRoots = [
  "site/src",
  "docs/listing/openai/review-video/src",
  "packages/bionic-reading/src",
  "packages/focus-mcp/src",
  "packages/focus-explorer/src",
];

export const typeAwareFiles = [
  "scripts/focus-profiles/auto-tree.ts",
  "scripts/focus-profiles/auto-steps.ts",
];

export const sourceIgnores = [
  "site/public/**",
  "scripts/vendor/**",
  "skills/engineering-workflows/visual-reports/assets/vendor/**",
  // Isolated fixtures own intentionally invalid/third-party sample projects.
  "skill-evals/architecture-compass/fixtures/**",
  "skill-evals/codex-memory-curator/fixtures/**",
  "skill-evals/codegraph-ast-grep/fixtures/**",
  "skill-evals/codegraph-ast-grep/behavioral-baseline/**",
  "skill-evals/skillopt-setup/fixtures/**",
];
