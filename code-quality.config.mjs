import { sourceIgnores, sourceRoots } from "./scripts/quality/scope.mjs";

export default {
  roots: sourceRoots,
  lint: {
    config: "oxlint.config.mjs",
    disableNestedConfig: true,
    typeAware: true,
    baseline: "tools/quality/lint-baseline.json",
  },
  format: { config: "oxfmt.config.mjs", ignorePath: ".oxfmtignore", threads: 1, roots: ["."] },
  deadcode: { config: "knip.config.mjs" },
  duplicates: { ignore: sourceIgnores },
  architecture: { config: ".dependency-cruiser.mjs" },
  changedBase: "HEAD",
  extensions: [
    "quality:baseline:history",
    "lint",
    "quality:lint:types",
    "quality:architecture:site",
    "quality:architecture:focus",
    "quality:architecture:explorer",
  ],
};
