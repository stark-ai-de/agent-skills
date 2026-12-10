import shared from "@servrox/code-quality/dependency-cruiser";

export default {
  ...shared,
  options: {
    ...shared.options,
    exclude: {
      path: [
        "(^|/)(build|coverage|dist|node_modules)/",
        "^site/public/",
        "^scripts/vendor/",
        "^skills/engineering-workflows/visual-reports/assets/vendor/",
        "^skill-evals/(architecture-compass|codex-memory-curator|codegraph-ast-grep|skillopt-setup)/fixtures/",
        "^skill-evals/codegraph-ast-grep/behavioral-baseline/",
      ].join("|"),
    },
  },
};
