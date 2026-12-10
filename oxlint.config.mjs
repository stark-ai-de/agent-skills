import antiSlop from "@servrox/code-quality/oxlint/anti-slop";
import core from "@servrox/code-quality/oxlint/core";
import modularity, {
  exportRestrictions,
  functionRestrictions,
} from "@servrox/code-quality/oxlint/modularity";
import react from "@servrox/code-quality/oxlint/react";
import strict from "@servrox/code-quality/oxlint/strict";

import { sourceIgnores } from "./scripts/quality/scope.mjs";

export default {
  extends: [core, strict, modularity, antiSlop],
  env: { node: true, browser: false },
  options: { denyWarnings: true, reportUnusedDisableDirectives: "error" },
  ignorePatterns: [...(core.ignorePatterns ?? []), ...sourceIgnores],
  overrides: [
    {
      files: ["site/src/**/*.{js,jsx,ts,tsx}"],
      env: { browser: true },
    },
    {
      ...react,
      files: ["docs/listing/openai/review-video/src/**/*.{js,jsx,ts,tsx}"],
      plugins: [...core.plugins, ...react.plugins],
      env: { browser: true },
    },
    {
      // Manifest-declared package roots preserve their existing public API.
      // ADR-0080 permits exact entrypoint adaptations; internal owners stay checked.
      files: ["packages/bionic-reading/src/index.ts", "packages/focus-mcp/src/index.ts"],
      rules: { "modularity/no-reexports": "off" },
    },
    {
      // The exporter loads an explicitly selected, reviewed local recipe module.
      // CommonJS dynamic require remains forbidden, including in this entrypoint.
      files: [
        "skills/engineering-workflows/animated-readme-logo/scripts/export-readme-logo-animation.mjs",
      ],
      rules: { "import/no-dynamic-require": ["error", { esmodule: false }] },
    },
    {
      // The public ESM entrypoint and compatibility contract expose the complete API.
      // Product code imports the individual owners to avoid loading the public facade.
      files: ["packages/focus-mcp/src/index.ts", "packages/focus-mcp/src/contracts.ts"],
      rules: { "oxc/no-barrel-file": "off" },
    },
    {
      // Existing compatibility facades; all file/function budgets still apply.
      files: [
        "scripts/lib/animated-image.mjs",
        "scripts/lib/visual-assertions.mjs",
        "packages/focus-mcp/src/index.ts",
        "packages/focus-mcp/src/contracts.ts",
      ],
      rules: {
        "eslint-js/no-restricted-syntax": [
          "error",
          ...functionRestrictions,
          ...exportRestrictions.filter(
            ({ message }) =>
              message !== "Wildcard exports are restricted to explicit package entrypoints.",
          ),
        ],
      },
    },
  ],
};
