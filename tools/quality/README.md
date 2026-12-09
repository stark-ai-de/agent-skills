# Shared code quality

[ADR-0084](../../docs/adrs/0084-standardize-the-shared-code-quality-workflow.short.md) ([Long, canonical](../../docs/adrs/0084-standardize-the-shared-code-quality-workflow.long.md) · [Guide](../../docs/adrs/0084-standardize-the-shared-code-quality-workflow.guide.md)) requires the shared package and workflow. `code-quality.config.mjs` defines maintained source, framework scope, tool configuration and local extensions. The installed `@servrox/code-quality` package defines the shared rules and executes the gates. Use `pnpm run quality:check` for the same full gate used by Validate CI.

Install both dependency sets before running the full gate on a fresh checkout. The review video is an isolated project outside the root workspace; its React and Remotion types are required by the type-aware check.

```bash
pnpm install --frozen-lockfile
pnpm --dir docs/listing/openai/review-video install --frozen-lockfile
```

Run the quality commands through pnpm. Their native pre-scripts rebuild `@stark-ai-de/bionic-reading` with its existing `build` script before full checks, reports, changed-file checks, fixes, lint-baseline pruning and the typed extension. Focus imports that package's public declarations from `dist/index.d.ts`, which a fresh frozen install does not create. A compilation failure stops the requested command. The prerequisite runs silently so `pnpm --silent run quality:report --json` remains valid JSON; source selections and options still reach the unchanged shared CLI. `enablePrePostScripts` is explicit in the workspace configuration. These root hooks do not alter dependency installation or its build allowlist.

| Task                               | Command                                             |
| ---------------------------------- | --------------------------------------------------- |
| Verify package, scripts and scope  | `pnpm run quality:doctor`                           |
| Run the complete gate              | `pnpm run quality:check`                            |
| Check changed files                | `pnpm run quality:check:changed`                    |
| Compare with a branch              | `pnpm run quality:check:changed --base origin/main` |
| Inspect findings                   | `pnpm run quality:report`                           |
| Inspect selected files             | `pnpm run quality:report -- scripts/example.mjs`    |
| Export a machine-readable report   | `pnpm --silent run quality:report --json`           |
| Apply safe fixes to selected files | `pnpm run quality:fix -- scripts/example.mjs`       |
| Prune reduced lint allowances      | `pnpm run quality:baseline:prune`                   |
| Verify this consumer integration   | `pnpm run validate:quality`                         |

Pass options such as `--base` and `--json` directly to the pnpm script. Use `--` only before explicit source paths; pnpm forwards it to the package, where it ends option parsing.

The Git-scoped `quality:check:changed` command checks without the lint migration allowance. Existing debt in touched files can therefore fail this focused check. Use `quality:report -- <files>` to inspect those findings against the approved allowance, and the full `quality:check` to evaluate the required suite.

The complete gate runs shared lint, format, Knip, clone detection and dependency analysis. The `lint` extension preserves native correctness for repository scripts. Shared lint enables type analysis within the maintained TypeScript roots in `scripts/quality/scope.mjs`: `site/src`, `docs/listing/openai/review-video/src`, `packages/bionic-reading/src` and `packages/focus-mcp/src`. The Reader source uses the browser environment; the rest of the Focus service retains the Node environment. Outside those roots, only type-aware rules are disabled; ordinary rules remain active. The full pass validates unused directives against every applicable rule, including typed rules in the qualified roots.

The `quality:lint:types` extension independently requires zero type-aware findings in those roots, preserving inherited rule options and scoped overrides. This filtered pass does not reject directives for ordinary rules it omits. Format uses the root Oxfmt configuration and `.oxfmtignore`. Fixes require explicit maintained files. Review the resulting diff and run the complete gate before committing.

The type-aware extension creates a uniquely named temporary configuration beside `oxlint.config.mjs` and removes it after the child process exits. Keeping that directory context preserves native override and ignore patterns; the extension requires a writable repository root.

The `quality:architecture:site` and `quality:architecture:focus` extensions analyze the site and Focus service with their own `tsconfig.json`. Both preserve value imports under `verbatimModuleSyntax`, including imports referenced only in type positions; these edges must participate in runtime-cycle checks. Explicit `import type` edges remain erased. The full architecture gate continues to cover the other maintained source without imposing either project's compiler settings on the review video or Bionic runtime.

Knip declares the Bionic public entrypoints and the Focus API, worker, standalone server and browser entrypoints explicitly. Its Focus path mapping follows the compiled API imports back to their maintained source. The Pi host remains an optional peer used only by the Pi extension, and the separately pinned Vercel deployment binary is supplied by its installation helper. These narrow dependency declarations do not exclude maintained source.

## Existing lint debt

[initial-capture.json](initial-capture.json) records the original source, tools and analyzed inventory. [lint-baseline.json](lint-baseline.json) records approved diagnostic groups and numeric allowances. A passing comparison certifies that findings stayed within those allowances.

Validate CI compares the proposed lint baseline with the PR base. Fix the source, run the complete check, then prune and review any reduced allowances. A path move or upstream diagnostic-identity change that requires transferring allowances is a separate decision for the repository maintainer. The other gates start by reporting their actual findings. Record the repo owner's choice before introducing a new baseline.

## Updating and extending the policy

Use the `code-quality` skill to repair or update the integration. The manifest selects npm `latest`, and pnpm resolves a concrete release in the lockfile. Qualify the package and its required tools with a fresh frozen install, then run `pnpm run validate:quality`. Dependency Cruiser receives the JavaScript TypeScript compiler API through its targeted pnpm package extension. The workspace keeps its existing compiler versions.

Change reusable rules and report normalization in the shared package. Change scope, framework selection, dependency boundaries and extra root checks here. Add a local check to `extensions` in `code-quality.config.mjs` so its failure blocks the complete gate.
