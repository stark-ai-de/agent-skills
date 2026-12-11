import path from "node:path";
import { validateLegacyCaseLineage } from "../lib/legacy-case-lineage.mjs";
import { evalCaseErrors } from "./validator-input-checks.mjs";
import { contractContext } from "./contract-validation-context.mjs";

const { root, errors, requireFile } = contractContext;

const requiredEvalCases = [
  "explicit-options-request.md",
  "clear-setup-intent.md",
  "clear-update-intent.md",
  "broken-setup-doctor-routing.md",
  "ambiguous-workflow-selection.md",
  "agent-initiated-doctor-only.md",
  "doctor-project-opening-authority.md",
  "setup-target-guidance.md",
  "update-migrations-and-reconnect.md",
  "setup-idempotence.md",
  "analysis-is-internal-behavior.md",
  "visualization-action-boundary.md",
  "internal-reviewed-rewrite-boundary.md",
  "experimental-ast-grep-mcp-negative.md",
  "typecheck-only-negative.md",
];

const legacyCaseSourceCommit = "1d454f06375f3b74ba506fef54b664a2517674c0";

const legacyCaseSources = [
  {
    path: "skill-evals/codegraph-ast-grep/cases/advanced-migration-extension.md",
    sha256: "8cfbb48314c1968805531ba40d3e8bbbf54b972ec03720826afd9b2ab33e8f4d",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/ast-grep-structural-search.md",
    sha256: "bba4838338cc6993dd7019052e83daa090c341e42cec824e6baa248a02d2dbac",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/bounded-rewrite-after-approval.md",
    sha256: "dbb38811675a6d2e0a4fcd378e18a05dfe3469c1b42b43aa271f1f7411788768",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/codegraph-mcp-setup.md",
    sha256: "9fb75009ab6a2215842423d079d1297f82d866e9bc3e86205f1268b99ed75b10",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/cross-runtime-setup-boundaries.md",
    sha256: "b49fa5b07de1865a2b216497715b4832ddbfe90a3e68b91170316fe573019e1d",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/native-lsp-first.md",
    sha256: "78cc90a4cc4824865fc252a74d49072fb1125656a8930b56b5c6382f85ab7c21",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/refactor-planning.md",
    sha256: "f39bd2c511cf51a2ae34b03fa6fc5922fc0c5abfb134c297c49b4725702ddb82",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/repo-exploration-and-impact.md",
    sha256: "38f791475128eac1688f008037af7e41305a46ba92f185bef3d9f4c390557fb9",
  },
  {
    path: "skill-evals/codegraph-ast-grep/cases/security-policy-tool-boundary.md",
    sha256: "524920a8a0db30d4b811118ff2b28381171af53bc056610f01713dff0f6dea7d",
  },
];

const historicalCapturedSourceCases = [
  "stable-update-consent.md",
  "offline-update-check.md",
  "legacy-codegraph-capability-gate.md",
  "destructive-rewrite-negative.md",
];

for (const name of requiredEvalCases) {
  const relativePath = path.join("skill-evals", "codegraph-ast-grep", "cases", name);
  errors.push(...evalCaseErrors(relativePath, requireFile(relativePath)));
}

const legacyCaseLineage = validateLegacyCaseLineage({
  root,
  manifestRelative: "skill-evals/codegraph-ast-grep/legacy-case-lineage.json",
  expectedSourceCommit: legacyCaseSourceCommit,
  expectedSources: legacyCaseSources,
  expectedBaselineDirectory: `skill-evals/codegraph-ast-grep/legacy-case-baseline/${legacyCaseSourceCommit}`,
  runtimeDirectory: "skills/engineering-workflows/codegraph-ast-grep",
  activeTargetRoots: [
    "skills/engineering-workflows/codegraph-ast-grep",
    "skill-evals/codegraph-ast-grep/cases",
  ],
  forbiddenEvidenceRoots: [
    "skill-evals/codegraph-ast-grep/behavioral",
    "skill-evals/codegraph-ast-grep/runs",
    "skill-evals/codegraph-ast-grep/validator-fixtures",
    "skill-evals/codegraph-ast-grep/README.md",
    "skill-evals/codegraph-ast-grep/rubric.md",
  ],
});

errors.push(...legacyCaseLineage.errors);

export const scenarioInventory = {
  requiredEvalCases,
  historicalCapturedSourceCases,
  legacyCaseLineage,
};
