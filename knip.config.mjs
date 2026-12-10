import { sourceIgnores } from "./scripts/quality/scope.mjs";

export default {
  ignore: sourceIgnores,
  // The release tool exposes its dependency through an isolated production install.
  ignoreWorkspaces: ["scripts/release/forward-release-tool"],
  workspaces: {
    ".": {
      entry: [
        // Vercel loads each declared product route independently.
        "api/**/*.{ts,mjs}",
        // Vercel invokes this command from the root vercel.json.
        "scripts/build-mcp-hosting.mjs",
        // Direct CLI entrypoints launched by publishing workflows or qualification scripts.
        "scripts/catalog/validate-skills.mjs",
        "scripts/focus-profiles/build.mjs",
        "scripts/plugin/validate-{bundles,network-endpoints,plugin-evals,release-descriptor}.mjs",
        "scripts/release/{prepare-release-subjects,resolve-release-tag,verify-release-subject-attestation}.mjs",
        "scripts/repo/validate-scripts.mjs",
        "scripts/ssh/import-artifact.mjs",
        "scripts/validation/animated-readme-logo/{validate-evals,validate-runtime}.mjs",
        "scripts/validation/architecture-compass/{validate,verify-legacy-reference-source-lock}.mjs",
        "scripts/validation/change-impact/real-repository-witness.mjs",
        "scripts/validation/drawio-diagrams/{validate-fixtures,validate-visual-evals}.mjs",
        // The membership fixture copies this executable onto its isolated PATH as gh.
        "scripts/validation/release-membership-gh-fixture.mjs",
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
        "api/**/*.{ts,mjs}",
        "scripts/**/*.{js,mjs,cjs,ts}",
        "{skills,incubator,skill-evals}/**/*.{js,jsx,mjs,cjs,ts,tsx}",
        "*.config.mjs",
      ],
      // Shared Vercel routes load the same services after their native builds.
      paths: {
        "../../packages/focus-mcp/dist/handlers/*": ["./packages/focus-mcp/src/handlers/*"],
        "../../packages/skill-metadata-mcp/dist/http.mjs": [
          "./packages/skill-metadata-mcp/src/http.mjs",
        ],
      },
    },
    site: { entry: ["scripts/*.mjs"], project: ["src/**/*", "scripts/*.mjs", "*.config.mjs"] },
    "packages/bionic-reading": {
      entry: ["src/index.ts", "src/pi.ts", "src/cli.ts", "scripts/*.mjs", "test/*.test.{ts,mjs}"],
      project: ["{src,scripts,test}/**/*.{ts,mjs}"],
      // Only the Pi extension imports its host; the formatter and CLI keep that peer optional.
      ignoreDependencies: ["@earendil-works/pi-coding-agent"],
    },
    "packages/focus-mcp": {
      entry: [
        "api/*.ts",
        "src/index.ts",
        "src/server.ts",
        "src/format-worker.ts",
        "src/reader/app.ts",
        "src/reader/style.css",
        "scripts/*.mjs",
        "test/*.test.ts",
      ],
      project: ["{api,src,scripts,test}/**/*.{ts,mjs,css}"],
      // The API shims load the TypeScript service after compilation.
      paths: {
        "../dist/http.js": ["./src/http.ts"],
        "../dist/handlers/*": ["./src/handlers/*"],
      },
      // Deployment installs its separately pinned native CLI through install-vercel-cli.sh.
      ignoreBinaries: ["vercel"],
    },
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
