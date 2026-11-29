# Shared code quality

[ADR-0081](../../docs/adrs/0081-standardize-the-shared-code-quality-workflow.short.md) ([Long, canonical](../../docs/adrs/0081-standardize-the-shared-code-quality-workflow.long.md) · [Guide](../../docs/adrs/0081-standardize-the-shared-code-quality-workflow.guide.md)) requires the shared package and workflow. `code-quality.config.mjs` defines maintained source, framework scope, tool configuration and local extensions. The installed `@servrox/code-quality` package defines the shared rules and executes the gates. Use `pnpm run quality:check` for the same full gate used by Validate CI.

| Task                               | Command                                                |
| ---------------------------------- | ------------------------------------------------------ |
| Verify package, scripts and scope  | `pnpm run quality:doctor`                              |
| Run the complete gate              | `pnpm run quality:check`                               |
| Check changed files                | `pnpm run quality:check:changed`                       |
| Compare with a branch              | `pnpm run quality:check:changed -- --base origin/main` |
| Inspect findings                   | `pnpm run quality:report`                              |
| Inspect selected files             | `pnpm run quality:report -- scripts/example.mjs`       |
| Export a machine-readable report   | `pnpm --silent run quality:report -- --json`           |
| Apply safe fixes to selected files | `pnpm run quality:fix -- scripts/example.mjs`          |
| Prune reduced lint allowances      | `pnpm run quality:baseline:prune`                      |
| Verify this consumer integration   | `pnpm run validate:quality`                            |

The complete gate runs shared lint, format, Knip, clone detection and dependency analysis. The `lint` extension preserves native correctness for repository scripts. The `quality:lint:types` extension runs the enabled type-aware rules for the site and review-video source. The complete shared lint gate covers the ordinary rules in those sources. Format uses the root Oxfmt configuration and `.oxfmtignore`. Fixes require explicit maintained files. Review the resulting diff and run the complete gate before committing.

## Existing lint debt

[initial-capture.json](initial-capture.json) records the original source, tools and analyzed inventory. [lint-baseline.json](lint-baseline.json) records approved diagnostic groups and numeric allowances. A passing comparison certifies that findings stayed within those allowances.

Validate CI compares the proposed lint baseline with the PR base. Fix the source, run the complete check, then prune and review any reduced allowances. A path move or upstream diagnostic-identity change that requires transferring allowances is a separate decision for the repository maintainer. The other gates start by reporting their actual findings. Record the repo owner's choice before introducing a new baseline.

## Updating and extending the policy

Use the `code-quality` skill to repair or update the integration. The manifest selects npm `latest`, and pnpm resolves a concrete release in the lockfile. Qualify the package and its required tools with a fresh frozen install, then run `pnpm run validate:quality`. Dependency Cruiser receives the JavaScript TypeScript compiler API through its targeted pnpm package extension. The workspace keeps its existing compiler versions.

Change reusable rules and report normalization in the shared package. Change scope, framework selection, dependency boundaries and extra root checks here. Add a local check to `extensions` in `code-quality.config.mjs` so its failure blocks the complete gate.
