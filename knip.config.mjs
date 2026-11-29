import { sourceIgnores } from "./scripts/quality/scope.mjs";

export default {
  ignore: sourceIgnores,
  // The release tool exposes its dependency through an isolated production install.
  ignoreWorkspaces: ["scripts/release/forward-release-tool"],
  workspaces: {
    ".": {
      entry: [
        // Direct CLI entrypoints launched by publishing workflows or qualification scripts.
        "scripts/catalog/validate-skills.mjs",
        "scripts/plugin/validate-{bundles,network-endpoints,plugin-evals,release-descriptor}.mjs",
        "scripts/release/{prepare-release-subjects,resolve-release-tag}.mjs",
        "scripts/repo/validate-scripts.mjs",
        "scripts/ssh/import-artifact.mjs",
        "scripts/validation/animated-readme-logo/{validate-evals,validate-runtime}.mjs",
        "scripts/validation/architecture-compass/{validate,verify-legacy-reference-source-lock}.mjs",
        "scripts/validation/change-impact/real-repository-witness.mjs",
        "scripts/validation/drawio-diagrams/{validate-fixtures,validate-visual-evals}.mjs",
        "skill-evals/**/{validate-contract,validate-examples}.mjs",
        "skills/engineering-workflows/visual-reports/{assets/report-runtime.js,assets/graphite-grain/configurator.mjs,tests/browser*.mjs,scripts/lib/generator-entry.mjs}",
        "skills/**/scripts/*.{js,mjs,cjs}",
        "incubator/**/scripts/*.{js,mjs,cjs}",
        "skill-evals/**/*.{test,spec}.{js,mjs,ts}",
        "code-quality.config.mjs",
        "scripts/quality/lint-types.mjs",
      ],
      ignoreBinaries: ["agent-browser", "codex", "where", "xdg-open"],
      // This producer resolves release-please through the isolated forward-release workspace.
      ignoreDependencies: ["release-please"],
      project: [
        ".github/**/*.{js,mjs,cjs}",
        "scripts/**/*.{js,mjs,cjs,ts}",
        "{skills,incubator,skill-evals}/**/*.{js,jsx,mjs,cjs,ts,tsx}",
        "*.config.mjs",
      ],
    },
    site: { entry: ["scripts/*.mjs"], project: ["src/**/*", "scripts/*.mjs", "*.config.mjs"] },
    "packages/openai-ads-mcp": {
      entry: ["api/*.mjs", "test/*.test.mjs"],
      // Build copies src/vercel.mjs to the dist entry resolved by the API shim.
      paths: { "../dist/src/vercel.mjs": ["./src/vercel.mjs"] },
      project: ["{api,src,scripts,test}/**/*.mjs", "build.mjs"],
    },
    "packages/skill-metadata-mcp": {
      entry: ["api/*.mjs", "test/*.test.mjs"],
      project: ["{api,src,test}/**/*.mjs", "build.mjs"],
    },
    "docs/listing/openai/review-video": {
      entry: ["src/index.ts", "record-server.mjs", "remotion.config.ts"],
      project: ["src/**/*.{ts,tsx}", "*.mjs", "remotion.config.ts"],
      // JSX runtime and type declarations are selected by the isolated Remotion toolchain.
      ignoreDependencies: ["react", "react-dom", "@types/react"],
      ignoreBinaries: ["tsc"],
    },
  },
};
