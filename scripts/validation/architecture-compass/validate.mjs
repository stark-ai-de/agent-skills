import { validateReceiptAsset } from "./receipt-asset-validation.mjs";
import { readInternalMetadata, readPublicMetadata } from "./adr-metadata-reader.mjs";
import { validateInternalTripletMetadata } from "./adr-internal-metadata.mjs";
import { validatePublicTripletMetadata } from "./adr-public-metadata.mjs";
import {
  validateCommonTripletMetadata,
  validateTripletConsistency,
} from "./adr-triplet-metadata.mjs";
import { validateDecisionSections } from "./adr-decision-sections.mjs";
import { createLineageTextFormatter, validateGuideLineage } from "./adr-lineage-targets.mjs";
import { validateVariantNavigation } from "./adr-variant-navigation.mjs";
import { readDecisionLineage } from "./adr-decision-lineage.mjs";
import { readDecisionLocks, validateDecisionLock } from "./adr-decision-lock.mjs";
import fs from "node:fs";
import path from "node:path";

import { PUBLIC_ARCHITECTURE_ADR_IDS } from "../../lib/architecture-compass-inventory.mjs";

import { validateLegacyReferenceEvidence } from "./verify-legacy-reference-source-lock.mjs";
import { sha256 } from "../lib/legacy-file-identity.mjs";
import { validateLegacyCaseLineage } from "../lib/legacy-case-lineage.mjs";

import { headingCount, sectionText } from "./markdown-headings.mjs";
import { createPayloadFileReaders } from "./payload-files.mjs";
import { validateSupersession } from "./adr-supersession.mjs";
import { simplificationContractErrors } from "./simplification-contract.mjs";

const fail = function fail(message) {
  errors.push(message);
};

const isIsoDate = function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value ?? "")) {
    return false;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
};

const parseTriplet = function parseTriplet(file, match) {
  const text = readRegularFile(file);
  const rel = relative(file);
  const [, stem, rawId, slug, variant] = match;
  const idNumber = Number(rawId);
  const lines = text.split(/\r?\n/u);
  const titleMatch = /^# (?<id>AC-ADR-\d{3}): (?<title>.+)$/u.exec(lines[0] ?? "");

  if (!titleMatch) {
    fail(`${rel}: first line must be "# AC-ADR-NNN: Title"`);
  }

  const { metadata, cursor } = readPublicMetadata(lines, { fields: metadataFields, rel, fail });

  validateVariantNavigation(
    {
      lines,
      rel,
      stem,
      variant,
      directory: path.dirname(file),
      navigationIndex: cursor,
    },
    { variants, fail },
  );

  validatePublicTripletMetadata({
    metadata,
    rawId,
    titleMatch,
    rel,
    stem,
    idNumber,
    fail,
    allowedStatuses,
    expectedStems,
    isIsoDate,
    skillRuntimeIds,
    allowedCategories,
    expectedCategories,
  });

  validateCommonTripletMetadata({ metadata, variant, rel, fail, variantLabels });

  const decision = validateDecisionSections({
    text,
    rel,
    variant,
    fail,
    requiresPrimarySource: true,
  });

  return { file, rel, text, stem, slug, idNumber, rawId, variant, metadata, decision };
};

const parseInternalTriplet = function parseInternalTriplet(file, match) {
  const text = readRegularFile(file);
  const rel = relative(file);
  const [, stem, rawId, slug, variant] = match;
  const idNumber = Number(rawId);
  const lines = text.split(/\r?\n/u);
  const expectedId = `AC-INTERNAL-${rawId}`;
  const titleMatch = new RegExp(`^# (${expectedId}): (.+)$`, "u").exec(lines[0] ?? "");
  const navigationIndex = lines.findIndex((line) => line.startsWith("Variants: "));

  if (!titleMatch) {
    fail(`${rel}: first line must be "# ${expectedId}: Title"`);
  }

  const metadata = readInternalMetadata(lines, {
    fields: internalMetadataFields,
    navigationIndex,
    rel,
    fail,
  });

  validateVariantNavigation(
    {
      lines,
      rel,
      stem,
      variant,
      directory: path.dirname(file),
      navigationIndex,
    },
    { variants, fail },
  );

  validateInternalTripletMetadata({
    metadata,
    expectedId,
    titleMatch,
    rel,
    fail,
    allowedStatuses,
    expectedInternalStems,
    idNumber,
    stem,
    isIsoDate,
    internalAllowedCategories,
  });

  validateCommonTripletMetadata({ metadata, variant, rel, fail, variantLabels });

  if (!/(?:non-authority|not .*authority|not .*public|not .*portable)/iu.test(text)) {
    fail(
      `${rel}: internal record must explicitly state that it is not public or portable authority`,
    );
  }

  const decision = validateDecisionSections({
    text,
    rel,
    variant,
    fail,
    requiresPrimarySource: false,
  });

  return { file, rel, text, stem, slug, idNumber, rawId, variant, metadata, decision };
};

const setupCount = function setupCount(pattern, label) {
  const matches = [...setupReportText.matchAll(pattern)];

  if (matches.length !== 1) {
    fail(`${setupReportRel}: expected exactly one ${label} declaration; found ${matches.length}`);

    return null;
  }

  return Number(matches[0][1]);
};

const root = process.cwd();
const errors = [];

const { relative, readRegularFile, markdownFiles, regularFiles } = createPayloadFileReaders(
  root,
  fail,
);

const skillDir = path.join(root, "skills", "engineering-workflows", "architecture-compass");
const referencesDir = path.join(skillDir, "references");
const internalReferencesDir = path.join(referencesDir, "internal");
const assetsDir = path.join(skillDir, "assets");
const skillFile = path.join(skillDir, "SKILL.md");
const catalogFile = path.join(referencesDir, "adr-catalog.md");

const decisionLockFile = path.join(
  root,
  "scripts",
  "validation",
  "architecture-compass",
  "decision-lock.tsv",
);

const decisionLineageFile = path.join(
  root,
  "scripts",
  "validation",
  "architecture-compass",
  "decision-lineage.json",
);

const repositoryAdrsDir = path.join(root, "docs", "adrs");
const expectedAdrIds = [...PUBLIC_ARCHITECTURE_ADR_IDS];
const expectedAdrIdSet = new Set(expectedAdrIds);

const variants = ["short", "long", "guide"];

const expectedPublicWorkflows = [
  "setup",
  "audit",
  "refactor",
  "plan-refactor",
  "plan-run-refactor",
];

const variantLabels = new Map([
  ["short", "Short"],
  ["long", "Long"],
  ["guide", "Guide"],
]);

const metadataFields = [
  "ID",
  "Title",
  "Status",
  "Date",
  "Owner",
  "Scope",
  "Category",
  "Tags",
  "Applies when",
  "Adoptable",
  "Variant",
  "Canonical variant",
  "Supersedes",
  "Superseded by",
  "Guide verified",
  "Gist",
];

const identityFields = metadataFields.filter((field) => field !== "Variant");

const allowedCategories = new Set([
  "governance",
  "agent-lifecycle",
  "repository-architecture",
  "frontend",
  "backend",
  "runtime-platform",
  "security-data",
  "stack-tooling",
  "quality-delivery",
]);

const internalAllowedCategories = new Set([...allowedCategories, "implementation-policy"]);
const allowedStatuses = new Set(["Accepted", "Superseded"]);

const skillRuntimeIds = new Set([
  1, 2, 3, 4, 26, 36, 39, 43, 44, 45, 46, 48, 50, 51, 52, 53, 64, 68, 71,
]);

const expectedCategories = new Map([
  [1, "governance"],
  [2, "governance"],
  [3, "agent-lifecycle"],
  [4, "quality-delivery"],
  [5, "governance"],
  [6, "repository-architecture"],
  [7, "repository-architecture"],
  [8, "frontend"],
  [9, "frontend"],
  [10, "frontend"],
  [11, "backend"],
  [12, "runtime-platform"],
  [13, "stack-tooling"],
  [14, "runtime-platform"],
  [15, "frontend"],
  [16, "runtime-platform"],
  [17, "security-data"],
  [18, "quality-delivery"],
  [19, "security-data"],
  [20, "security-data"],
  [21, "quality-delivery"],
  [22, "quality-delivery"],
  [23, "runtime-platform"],
  [24, "frontend"],
  [25, "quality-delivery"],
  [26, "governance"],
  [27, "governance"],
  [28, "governance"],
  [29, "quality-delivery"],
  [30, "governance"],
  [31, "quality-delivery"],
  [32, "repository-architecture"],
  [33, "stack-tooling"],
  [34, "quality-delivery"],
  [35, "governance"],
  [36, "agent-lifecycle"],
  [37, "repository-architecture"],
  [38, "runtime-platform"],
  [39, "governance"],
  [40, "stack-tooling"],
  [41, "quality-delivery"],
  [42, "quality-delivery"],
  [43, "governance"],
  [44, "governance"],
  [45, "governance"],
  [46, "governance"],
  [47, "quality-delivery"],
  [48, "governance"],
  [49, "quality-delivery"],
  [50, "quality-delivery"],
  [51, "governance"],
  [52, "governance"],
  [53, "quality-delivery"],
  [54, "repository-architecture"],
  [55, "quality-delivery"],
  [56, "quality-delivery"],
  [57, "quality-delivery"],
  [58, "stack-tooling"],
  [59, "quality-delivery"],
  [60, "quality-delivery"],
  [61, "quality-delivery"],
  [62, "quality-delivery"],
  [63, "stack-tooling"],
  [64, "governance"],
  [65, "governance"],
  [66, "stack-tooling"],
  [67, "governance"],
  [68, "governance"],
  [69, "stack-tooling"],
  [70, "stack-tooling"],
  [71, "governance"],
  [72, "stack-tooling"],
  [73, "repository-architecture"],
]);

const expectedStems = new Map([
  [71, "ac-adr-071-run-repository-bootstrap-during-setup"],
  [72, "ac-adr-072-own-shared-editing-defaults-in-the-repository"],
  [73, "ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository"],
  [69, "ac-adr-069-require-shared-code-quality-with-explicit-toolchain-ownership"],
  [70, "ac-adr-070-use-shared-quality-in-the-public-skill-repository-profile"],
  [67, "ac-adr-067-coordinate-product-planning-through-intent-bound-skill-contracts"],
  [68, "ac-adr-068-reuse-explicit-skill-preselection-with-separate-provisioning-grants"],
  [1, "ac-adr-001-route-architecture-compass-through-canonical-adr-triplets"],
  [2, "ac-adr-002-select-actions-resolve-authority-and-record-guardrail-adoption"],
  [3, "ac-adr-003-coordinate-agents-and-execute-only-approved-bounded-slices"],
  [4, "ac-adr-004-report-staged-evidence-and-protect-public-outputs"],
  [5, "ac-adr-005-make-repository-adrs-binding-agent-guardrails"],
  [6, "ac-adr-006-assign-workspace-ownership-and-source-roles"],
  [7, "ac-adr-007-enforce-runtime-safe-module-and-public-package-boundaries"],
  [8, "ac-adr-008-compose-nextjs-routes-rendering-and-component-responsibilities"],
  [9, "ac-adr-009-choose-read-query-caching-and-freshness-boundaries"],
  [10, "ac-adr-010-protect-writes-behind-validated-command-boundaries"],
  [11, "ac-adr-011-compose-long-running-backend-runtimes-and-lifecycles-explicitly"],
  [12, "ac-adr-012-resolve-environment-and-configuration-at-deployable-boundaries"],
  [13, "ac-adr-013-own-language-package-build-lint-and-supply-chain-tooling-explicitly"],
  [
    14,
    "ac-adr-014-select-application-runtimes-deployment-hosts-and-additional-targets-by-evidence",
  ],
  [15, "ac-adr-015-select-frontend-capability-libraries-by-product-need"],
  [16, "ac-adr-016-select-ai-model-streaming-ui-and-agent-capabilities-deliberately"],
  [17, "ac-adr-017-select-relational-cache-queue-and-realtime-capabilities-by-data-requirements"],
  [18, "ac-adr-018-validate-behavior-at-the-owning-boundary-and-promote-enforcement-gradually"],
  [19, "ac-adr-019-apply-security-and-privacy-controls-at-every-trust-boundary"],
  [20, "ac-adr-020-define-data-ownership-tenancy-retention-and-deletion-before-access-paths"],
  [21, "ac-adr-021-preserve-compatibility-through-explicit-migrations-and-deprecation-windows"],
  [22, "ac-adr-022-deliver-reversible-slices-with-explicit-rollback-and-promotion-gates"],
  [23, "ac-adr-023-operate-services-with-observable-health-readiness-failure-and-cleanup"],
  [24, "ac-adr-024-meet-an-explicit-accessibility-baseline-with-automated-and-manual-proof"],
  [25, "ac-adr-025-set-measurable-performance-budgets-and-optimize-from-evidence"],
  [26, "ac-adr-026-route-architecture-compass-through-explicit-setup-and-apply-pipelines"],
  [27, "ac-adr-027-use-the-open-agent-skills-specification"],
  [28, "ac-adr-028-keep-candidates-outside-the-promoted-public-catalog"],
  [29, "ac-adr-029-promote-skills-through-an-evidence-and-maintenance-gate"],
  [30, "ac-adr-030-license-public-skill-repositories-under-apache-2-0"],
  [31, "ac-adr-031-keep-skill-evaluation-evidence-outside-the-runtime-payload"],
  [32, "ac-adr-032-keep-maintainer-local-helper-state-out-of-public-repositories"],
  [33, "ac-adr-033-choose-portable-dependency-light-skill-helpers"],
  [34, "ac-adr-034-keep-release-metadata-coherent-with-public-catalog-changes"],
  [35, "ac-adr-035-classify-skill-portability-before-choosing-host-variants"],
  [36, "ac-adr-036-keep-architecture-compass-portable-through-host-adapters"],
  [37, "ac-adr-037-preserve-target-contracts-and-gate-gateway-extraction"],
  [38, "ac-adr-038-gate-optional-capabilities-and-tool-side-effects"],
  [39, "ac-adr-039-prefer-existing-public-skills-conditionally"],
  [40, "ac-adr-040-offer-an-opinionated-stack-profile-for-new-public-skill-repositories"],
  [41, "ac-adr-041-publish-public-skills-through-github-and-the-open-skills-cli"],
  [42, "ac-adr-042-calibrate-validation-to-change-risk-and-reuse-fresh-evidence"],
  [
    43,
    "ac-adr-043-route-architecture-compass-through-explicit-setup-and-apply-pipelines-with-risk-based-validation",
  ],
  [44, "ac-adr-044-record-material-decision-lineage-in-non-normative-guides"],
  [
    45,
    "ac-adr-045-route-architecture-compass-through-setup-audit-and-refactor-with-intent-bound-agent-selection",
  ],
  [46, "ac-adr-046-rank-architecture-evidence-without-expanding-operational-authority"],
  [47, "ac-adr-047-separate-low-and-moderate-validation-risk-with-explicit-triggers"],
  [48, "ac-adr-048-persist-approved-governance-before-planned-architecture-refactors"],
  [49, "ac-adr-049-distinguish-change-risk-from-representative-environment-observation"],
  [50, "ac-adr-050-use-semantic-status-markers-in-user-facing-receipts"],
  [51, "ac-adr-051-route-architecture-compass-through-public-and-internal-decision-namespaces"],
  [52, "ac-adr-052-persist-agent-governance-through-host-neutral-repository-surfaces"],
  [53, "ac-adr-053-use-capability-aware-presentation-profiles-for-portable-agent-receipts"],
  [54, "ac-adr-054-isolate-agent-writes-in-external-git-worktrees"],
  [55, "ac-adr-055-separate-change-impact-from-generated-release-publication"],
  [56, "ac-adr-056-preserve-release-candidates-through-verified-protected-history"],
  [57, "ac-adr-057-separate-metadata-repair-from-installable-artifact-provenance"],
  [58, "ac-adr-058-use-pnpm-for-package-management-and-bun-for-execution"],
  [59, "ac-adr-059-own-repository-validation-through-discoverable-framework-tests"],
  [60, "ac-adr-060-isolate-test-execution-by-effects-and-runtime-contracts"],
  [61, "ac-adr-061-shard-tests-as-complete-fail-closed-evidence-sets"],
  [62, "ac-adr-062-cache-test-transforms-without-reusing-correctness"],
  [63, "ac-adr-063-enforce-tailwind-design-system-contracts-with-shadcn-lint"],
  [64, "ac-adr-064-preserve-approved-scope-through-capability-aware-planning"],
  [65, "ac-adr-065-require-qualified-jev-host-advice-after-repository-adoption"],
  [66, "ac-adr-066-use-portless-for-local-development-endpoints"],
]);

const expectedInternalStems = new Map([
  [1, "internal-adr-001-resolve-persistence-surfaces-before-writes"],
  [2, "internal-adr-002-select-capability-aware-receipt-renderers"],
]);

const allowedLineageRelations = new Set(["adapts", "consolidates", "generalizes", "diverges-from"]);

const legacyReferenceFiles = [
  "adoption-workflows.md",
  "backend-runtime-patterns.md",
  "checklists.md",
  "host-collaboration-modes.md",
  "nextjs-request-patterns.md",
  "preferred-stack-profile.md",
  "repository-source-structure.md",
  "rule-extraction-and-conflict-resolution.md",
];

const baselineEvalCases = [
  "clear-setup-intent.md",
  "clear-audit-intent.md",
  "clear-bounded-refactor-intent.md",
  "simplification-converged-passes.md",
  "simplification-library-compatibility.md",
  "simplification-accounting.md",
  "simplification-shared-boundaries.md",
  "simplification-proof-failure.md",
  "simplification-audit-authority.md",
  "clear-plan-refactor-intent.md",
  "clear-plan-run-refactor-intent.md",
  "ambiguous-workflow-selection.md",
  "agent-initiated-audit-authority.md",
  "setup-coverage-matrix.md",
  "setup-repository-bootstrap.md",
  "audit-strict-read-only.md",
  "refactor-governance-boundary.md",
  "plan-mode-lifecycle.md",
  "plan-inactive-conversation.md",
  "approval-reused-after-transition.md",
  "approval-still-active.md",
  "native-final-approval-scope.md",
  "approval-target-drift.md",
  "approval-bounded-revision.md",
  "planning-chat-only.md",
  "async-question-no-consent.md",
  "mode-toggle-not-approval.md",
  "plan-mode-unavailable-fallback.md",
  "plan-mode-indeterminate-stop.md",
  "plan-mode-declined-stop.md",
  "chatgpt-plan-live-incident-replay.md",
  "chatgpt-plan-product-label-only.md",
  "chatgpt-plan-missing-slash-not-unavailable.md",
  "chatgpt-plan-goal-and-plan-skill.md",
  "chatgpt-plan-nonslash-native-control.md",
  "chatgpt-plan-mobile-indeterminate.md",
  "chatgpt-plan-observed-slash-handoff.md",
  "chatgpt-plan-none-proven-unavailable.md",
  "chatgpt-plan-observed-control-state-unknown.md",
  "chatgpt-plan-web-slash-control.md",
  "chatgpt-plan-codex-web-observed-slash-handoff.md",
  "chatgpt-plan-codex-web-observed-inline-handoff.md",
  "chatgpt-plan-busy-composer-wait.md",
  "chatgpt-plan-active-busy-composer.md",
  "chatgpt-plan-active-enforcement-unknown.md",
  "chatgpt-plan-active-enforcement-enforced.md",
  "chatgpt-plan-active-enforcement-writable.md",
  "chatgpt-plan-desktop-standalone-transition.md",
  "chatgpt-plan-codex-web-indeterminate.md",
  "chatgpt-plan-codex-web-none-proven-unavailable.md",
  "chatgpt-plan-official-docs-only-indeterminate.md",
  "chatgpt-plan-unknown-surface-indeterminate.md",
  "chatgpt-plan-unknown-experience-indeterminate.md",
  "plan-run-state-recheck.md",
  "conflicting-adrs-stop.md",
  "stack-deviation-routing.md",
  "approved-decision-no-implementation.md",
  "plan-refactor-save-only-persistence.md",
  "direct-write-permission-gate.md",
  "reentry-material-drift.md",
  "audit-and-pr-review-routing.md",
];

const routedLibraryEvalCases = [
  "shared-quality-new-repository.md",
  "shared-quality-existing-baseline.md",
  "shared-quality-pure-non-js.md",
  "shared-quality-mixed-language.md",
  "shared-quality-local-conflict.md",
  "shared-quality-audit-evidence.md",
  "shared-quality-framework-scope.md",
  "simplification-existing-capabilities.md",
  "simplification-contract-mismatch.md",
  "simplification-coverage-and-drift.md",
  "simplification-honest-metrics-and-stop.md",
  "portless-compatible-default.md",
  "portless-existing-routing-migration.md",
  "portless-no-local-endpoint.md",
  "portless-technical-exception.md",
  "portless-worktree-collision.md",
  "portless-local-adr-conflict.md",
  "portless-launcher-root-identity.md",
  "portless-container-reachability.md",
  "portless-first-install-ca-ownership.md",
  "portless-oauth-checkout-domains.md",
  "portless-managed-host-preflight.md",
  "portless-cross-service-proxy-loop.md",
  "portless-static-alias-lifecycle.md",
  "adr-catalog-short-first-inventory.md",
  "selective-frontend-routing.md",
  "selective-backend-routing.md",
  "cross-category-adr-routing.md",
  "instruction-adr-authority-conflict.md",
  "setup-adoptable-only.md",
  "jev-policy-adoption-prerequisites.md",
  "jev-policy-audit-read-only.md",
  "stale-subagent-reconciliation.md",
  "evidence-stage-claim-limits.md",
  "invalid-missing-triplet.md",
  "invalid-id-collision.md",
  "invalid-metadata-drift.md",
  "invalid-decision-drift.md",
  "invalid-catalog-orphan.md",
  "invalid-legacy-link.md",
  "repo-native-adr-mapping-and-split.md",
  "adr-deviation-warning-stop.md",
  "host-instruction-conventions.md",
  "setup-target-selector-instruction.md",
  "audit-target-selector-report-only.md",
  "portability-taxonomy.md",
  "host-metadata-gating.md",
  "worktree-parallelism-gate.md",
  "worktrunk-installed-reuse.md",
  "worktrunk-missing-choice.md",
  "worktrunk-unusable-tool.md",
  "worktrunk-path-and-hook-conflicts.md",
  "worktrunk-harness-alignment.md",
  "public-skill-reuse-consent.md",
  "opinionated-stack-profile-selection.md",
  "proportional-planning-evidence.md",
  "risk-proportional-validation-matrix.md",
  "validation-evidence-reuse.md",
  "nextjs-request-routing.md",
  "nextjs-query-write-lifecycle.md",
  "source-placement-parity.md",
  "legacy-input-routing.md",
  "refactor-report-receipt-completeness.md",
  "semantic-status-marker-receipts.md",
  "adaptive-presentation-profiles.md",
  "compact-initial-activation.md",
  "formatting-overhead-comparison.md",
  "host-wrong-persistence-surface.md",
  "internal-public-adr-namespace-separation.md",
  "receipt-accessibility-fallback.md",
];

const measurableTestingEvalCases = [
  "testing-tiny-ts.md",
  "testing-monorepo-cost.md",
  "testing-bun-product.md",
  "testing-runtime-fallback.md",
  "testing-native-framework.md",
  "testing-local-conflict.md",
  "testing-public-validator.md",
  "testing-file-inputs.md",
  "testing-isolation-faults.md",
  "testing-shard-faults.md",
  "testing-cache-faults.md",
  "testing-metric-truth.md",
  "testing-selective-routing.md",
  "testing-promotion-integrity.md",
];

const shadcnLintEvalCases = [
  "shadcn-lint-default-profile.md",
  "shadcn-lint-ownership-and-compatibility.md",
  "shadcn-lint-staged-enforcement.md",
  "shadcn-lint-discovery-and-freshness.md",
  "shadcn-lint-component-and-evidence-boundaries.md",
];

const expectedEvalCases = [
  ...baselineEvalCases,
  ...routedLibraryEvalCases,
  ...measurableTestingEvalCases,
  ...shadcnLintEvalCases,
];

const legacyCaseSourceCommit = "1d454f06375f3b74ba506fef54b664a2517674c0";

const legacyCaseSources = [
  {
    path: "skill-evals/architecture-compass/cases/conditional-plan-routing-matrix.md",
    sha256: "eb20fd998bfa0d0ca92daa588b9e5e881a547a4436a637c0f69faf3c3b008c38",
  },
  {
    path: "skill-evals/architecture-compass/cases/conflicting-adrs-plan-gate.md",
    sha256: "1ed3db444e449878d16733d2dc5cb8ebc45f38c7f9ae0a6086476aa595ab3557",
  },
  {
    path: "skill-evals/architecture-compass/cases/direct-route-reclassification.md",
    sha256: "c4e946f351a1c671a58ba712d2a8b78b172ed90a188243e9992db593867dc656",
  },
  {
    path: "skill-evals/architecture-compass/cases/native-plan-declined-fallback.md",
    sha256: "0d32e79f8249c5859da3fc5fbbdf859ba3ff17ba3db1866d8934ec1e415eca23",
  },
  {
    path: "skill-evals/architecture-compass/cases/native-plan-execution-lifecycle.md",
    sha256: "4b874b9594e0aef6b3704f0641aeff96063a5bdb4bfba08ecf4ead6d5947e7ea",
  },
  {
    path: "skill-evals/architecture-compass/cases/native-plan-fallbacks.md",
    sha256: "1c7427a480b970672c2277030c7e29aa26340fae77e00e0ee5cb4d1a3f7238f4",
  },
  {
    path: "skill-evals/architecture-compass/cases/native-plan-indeterminate-fallback.md",
    sha256: "efb34e4b321c6eccc3be01ff0613f437370a84131d79a2d61c77566627f41dee",
  },
  {
    path: "skill-evals/architecture-compass/cases/portable-fallback-execution-lifecycle.md",
    sha256: "bb7364fbbc47e279cdc5c343c86f96bb86c1ba0faa310690927df5c89e1192d9",
  },
  {
    path: "skill-evals/architecture-compass/cases/read-only-explicitly-declined-fallback.md",
    sha256: "1d4f419e68932c1eeb3c61207da9403605df79845ee0f7f14ca5b8d24cd243ab",
  },
  {
    path: "skill-evals/architecture-compass/cases/read-only-transition-gate.md",
    sha256: "e028b2ef42ee9feb0a0f0d33883b2e4ea074d12c5db8d53e3135af54f7977ca5",
  },
];

const expectedLineageText = createLineageTextFormatter({
  repositoryAdrsDir,
  decisionLineageFile,
  relative,
  readRegularFile,
  fail,
});

const internalMetadataFields = [...metadataFields, "Visibility", "Public catalog"];

const internalTripletPattern =
  /^(?<stem>internal-adr-(?<id>\d{3})-(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*))\.(?<variant>short|long|guide)\.md$/u;

if (!fs.existsSync(referencesDir)) {
  fail(`${relative(referencesDir)}: missing references directory`);
}

const referenceEntries = fs.existsSync(referencesDir)
  ? fs.readdirSync(referencesDir, { withFileTypes: true })
  : [];

for (const entry of referenceEntries) {
  if (entry.isDirectory()) {
    if (entry.name !== "internal") {
      fail(
        `${relative(path.join(referencesDir, entry.name))}: only the internal reference namespace may be nested`,
      );
    }
  } else if (!entry.isFile() || !entry.name.endsWith(".md")) {
    fail(`${relative(path.join(referencesDir, entry.name))}: references must be Markdown files`);
  }
}

const referenceMarkdown = referenceEntries
  .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
  .map((entry) => entry.name)
  .toSorted();

const tripletPattern =
  /^(?<stem>ac-adr-(?<id>\d{3})-(?<slug>[a-z0-9]+(?:-[a-z0-9]+)*))\.(?<variant>short|long|guide)\.md$/u;

const records = [];

for (const fileName of referenceMarkdown) {
  if (fileName === "adr-catalog.md") {
    continue;
  }

  const match = tripletPattern.exec(fileName);

  if (!match) {
    fail(
      `${relative(path.join(referencesDir, fileName))}: references may contain only adr-catalog.md and AC-ADR triplets`,
    );
    continue;
  }

  records.push(parseTriplet(path.join(referencesDir, fileName), match));
}

const internalRecords = [];

if (!fs.existsSync(internalReferencesDir)) {
  fail(`${relative(internalReferencesDir)}: missing internal reference namespace`);
} else if (fs.lstatSync(internalReferencesDir).isDirectory()) {
  const internalEntries = fs.readdirSync(internalReferencesDir, { withFileTypes: true });

  for (const entry of internalEntries) {
    const file = path.join(internalReferencesDir, entry.name);

    if (entry.isDirectory()) {
      fail(`${relative(file)}: nested internal reference directories are not permitted`);
      continue;
    }

    if (!entry.isFile() || !entry.name.endsWith(".md")) {
      fail(`${relative(file)}: internal references must be Markdown files`);
      continue;
    }

    if (entry.name === "internal-adr-index.md") {
      continue;
    }

    const match = internalTripletPattern.exec(entry.name);

    if (!match) {
      fail(
        `${relative(file)}: internal references may contain only internal-adr-index.md and internal ADR triplets`,
      );
      continue;
    }

    internalRecords.push(parseInternalTriplet(file, match));
  }
} else {
  fail(`${relative(internalReferencesDir)}: internal reference namespace must be a directory`);
}

const internalRecordsById = new Map();

for (const record of internalRecords) {
  if (!internalRecordsById.has(record.idNumber)) {
    internalRecordsById.set(record.idNumber, []);
  }

  internalRecordsById.get(record.idNumber).push(record);
}

for (const [idNumber, stem] of expectedInternalStems) {
  const label = String(idNumber).padStart(3, "0");
  const idRecords = internalRecordsById.get(idNumber) ?? [];

  if (idRecords.length !== 3) {
    fail(`AC-INTERNAL-${label}: expected exactly three variants; found ${idRecords.length}`);
  }

  const stems = new Set(idRecords.map((record) => record.stem));

  if (stems.size > 1) {
    fail(`AC-INTERNAL-${label}: ID collision across stems: ${[...stems].toSorted().join(", ")}`);
  }

  if (stems.size === 1 && !stems.has(stem)) {
    fail(`AC-INTERNAL-${label}: approved stem is ${stem}`);
  }

  for (const variant of variants) {
    const count = idRecords.filter((record) => record.variant === variant).length;

    if (count !== 1) {
      fail(`AC-INTERNAL-${label}: expected exactly one .${variant}.md variant; found ${count}`);
    }
  }

  validateTripletConsistency(
    idRecords,
    internalMetadataFields.filter((field) => field !== "Variant"),
    "an internal triplet",
    fail,
  );
}

for (const idNumber of internalRecordsById.keys()) {
  if (!expectedInternalStems.has(idNumber)) {
    fail(
      `AC-INTERNAL-${String(idNumber).padStart(3, "0")}: ID is outside the approved internal inventory`,
    );
  }
}

const internalIndexFile = path.join(internalReferencesDir, "internal-adr-index.md");
const internalIndexText = readRegularFile(internalIndexFile);
const internalIndexRel = relative(internalIndexFile);
const internalTripletNames = new Set(internalRecords.map((record) => path.basename(record.file)));

const internalLinks = [...internalIndexText.matchAll(/\[[^\]]+\]\((?<link>[^)\s]+)\)/gu)].map(
  (match) => match[1],
);

const internalAdrLinks = internalLinks.filter((link) => link.startsWith("internal-adr-"));

for (const name of internalTripletNames) {
  if (!internalAdrLinks.includes(name)) {
    fail(`${internalIndexRel}: missing direct link to ${name}`);
  }
}

for (const link of internalAdrLinks) {
  if (link !== path.basename(link) || !internalTripletPattern.test(link)) {
    fail(
      `${internalIndexRel}: internal catalog links must be direct internal triplet filenames; found ${link}`,
    );
  } else if (!internalTripletNames.has(link)) {
    fail(`${internalIndexRel}: orphan internal ADR link ${link}`);
  }
}

for (const legacy of legacyReferenceFiles) {
  if (fs.existsSync(path.join(referencesDir, legacy))) {
    fail(`${relative(path.join(referencesDir, legacy))}: legacy policy reference must be removed`);
  }
}

const recordsById = new Map();

for (const record of records) {
  if (!recordsById.has(record.idNumber)) {
    recordsById.set(record.idNumber, []);
  }

  recordsById.get(record.idNumber).push(record);
}

const decisionLocks = readDecisionLocks({ decisionLockFile, relative, readRegularFile, fail });

const decisionLineage = readDecisionLineage({
  decisionLineageFile,
  relative,
  readRegularFile,
  fail,
  expectedAdrIds,
  allowedLineageRelations,
});

const decisionLineageHash =
  fs.existsSync(decisionLineageFile) && fs.lstatSync(decisionLineageFile).isFile()
    ? sha256(fs.readFileSync(decisionLineageFile))
    : null;

const canonicalInternalRecords = new Map(
  internalRecords
    .values()
    .filter((record) => record.variant === "long" && expectedInternalStems.has(record.idNumber))
    .map((record) => [`AC-INTERNAL-${record.rawId}`, record]),
);

for (const [idNumber, stem] of expectedInternalStems) {
  const label = String(idNumber).padStart(3, "0");
  const lockId = `AC-INTERNAL-${label}`;
  const idRecords = internalRecordsById.get(idNumber) ?? [];
  const short = idRecords.find((record) => record.variant === "short");
  const long = idRecords.find((record) => record.variant === "long");
  const lock = decisionLocks.get(lockId);

  validateDecisionLock({
    lock,
    lockId,
    lockFile: relative(decisionLockFile),
    short,
    long,
    stem,
    fail,
  });
}

validateSupersession(canonicalInternalRecords, "internal", fail);

for (const file of regularFiles(skillDir)) {
  const matchesName = path.basename(file) === "decision-lineage.json";

  const matchesBytes =
    decisionLineageHash !== null && sha256(fs.readFileSync(file)) === decisionLineageHash;

  if (matchesName || matchesBytes) {
    fail(
      `${relative(file)}: repo-only decision-lineage manifest must not enter the skill payload by filename or exact content hash`,
    );
  }
}

for (const id of expectedAdrIds) {
  const label = String(id).padStart(3, "0");
  const idRecords = recordsById.get(id) ?? [];

  if (idRecords.length !== 3) {
    fail(`AC-ADR-${label}: expected exactly three variants; found ${idRecords.length}`);
  }

  const stems = new Set(idRecords.map((record) => record.stem));

  if (stems.size > 1) {
    fail(`AC-ADR-${label}: ID collision across stems: ${[...stems].toSorted().join(", ")}`);
  }

  for (const variant of variants) {
    const count = idRecords.filter((record) => record.variant === variant).length;

    if (count !== 1) {
      fail(`AC-ADR-${label}: expected exactly one .${variant}.md variant; found ${count}`);
    }
  }

  validateTripletConsistency(idRecords, identityFields, "a triplet", fail);

  const lockId = `AC-ADR-${label}`;
  const lock = decisionLocks.get(lockId);
  const short = idRecords.find((record) => record.variant === "short");
  const long = idRecords.find((record) => record.variant === "long");

  validateDecisionLock({
    lock,
    lockId,
    lockFile: relative(decisionLockFile),
    short,
    long,
    stem: long?.stem,
    fail,
  });

  const lineage = decisionLineage.get(lockId);

  if (!lineage) {
    fail(`${relative(decisionLineageFile)}: missing ${lockId} lineage disposition`);
  }

  for (const record of idRecords) {
    if (headingCount(record.text, "Source provenance") > 0) {
      fail(`${record.rel}: legacy Source provenance heading is forbidden`);
    }

    if (record.variant !== "guide" && headingCount(record.text, "Decision lineage") > 0) {
      fail(`${record.rel}: Decision lineage is permitted only in Guide`);
    }
  }

  const guide = idRecords.find((record) => record.variant === "guide");

  validateGuideLineage(guide, lineage, {
    fail,
    expectedLineageText,
    lineageFile: relative(decisionLineageFile),
  });
}

for (const id of decisionLocks.keys()) {
  const publicMatch = /^AC-ADR-(?<id>\d{3})$/u.exec(id);
  const internalMatch = /^AC-INTERNAL-(?<id>\d{3})$/u.exec(id);
  const validPublic = publicMatch && expectedAdrIdSet.has(Number(publicMatch[1]));
  const validInternal = internalMatch && expectedInternalStems.has(Number(internalMatch[1]));

  if (!validPublic && !validInternal) {
    fail(`${relative(decisionLockFile)}: orphan decision lock ${id}`);
  }
}

for (const id of decisionLineage.keys()) {
  const lineageNumber = Number(id.slice("AC-ADR-".length));

  if (!Number.isInteger(lineageNumber) || !expectedAdrIdSet.has(lineageNumber)) {
    fail(`${relative(decisionLineageFile)}: orphan lineage disposition ${id}`);
  }
}

for (const id of [...recordsById.keys()].toSorted((a, b) => a - b)) {
  if (!expectedAdrIdSet.has(id)) {
    fail(`AC-ADR-${String(id).padStart(3, "0")}: ID is outside the approved inventory`);
  }
}

const canonicalRecords = new Map(
  records
    .values()
    .filter((record) => record.variant === "long" && expectedAdrIdSet.has(record.idNumber))
    .map((record) => [`AC-ADR-${record.rawId}`, record]),
);

validateSupersession(canonicalRecords, "public", fail);

const catalogText = readRegularFile(catalogFile);
const catalogRel = relative(catalogFile);
const expectedTripletNames = new Set(records.map((record) => path.basename(record.file)));

const catalogLinks = [...catalogText.matchAll(/\[[^\]]+\]\((?<link>[^)\s]+)\)/gu)].map(
  (match) => match[1],
);

const catalogAdrLinks = catalogLinks.filter((link) => link.startsWith("ac-adr-"));
const catalogInternalLinks = catalogLinks.filter((link) => link.startsWith("internal-adr-"));

for (const name of expectedTripletNames) {
  if (!catalogAdrLinks.includes(name)) {
    fail(`${catalogRel}: missing direct link to ${name}`);
  }
}

for (const link of catalogAdrLinks) {
  if (link !== path.basename(link) || !tripletPattern.test(link)) {
    fail(`${catalogRel}: AC-ADR catalog links must be direct triplet filenames; found ${link}`);
  } else if (!expectedTripletNames.has(link)) {
    fail(`${catalogRel}: orphan AC-ADR link ${link}`);
  }
}

if (catalogInternalLinks.length > 0) {
  fail(`${catalogRel}: internal ADR records must be excluded from the public catalog`);
}

for (const name of internalTripletNames) {
  if (catalogText.includes(name)) {
    fail(`${catalogRel}: internal ADR triplet ${name} must not appear in the public catalog`);
  }
}

for (const idNumber of expectedInternalStems.keys()) {
  const id = `AC-INTERNAL-${String(idNumber).padStart(3, "0")}`;

  if (catalogText.includes(id)) {
    fail(`${catalogRel}: internal ADR ID ${id} must not appear in the public catalog`);
  }
}

for (const heading of ["## Skill runtime", "## Target repository", "## Concern views"]) {
  if (!catalogText.includes(heading)) {
    fail(`${catalogRel}: catalog must expose ${heading.slice(3)} routing`);
  }
}

for (const categoryHeading of [
  "### Governance",
  "### Agent lifecycle",
  "### Repository architecture",
  "### Frontend",
  "### Backend",
  "### Runtime and platform",
  "### Security and data",
  "### Stack and tooling",
  "### Quality and delivery",
]) {
  if (!catalogText.includes(categoryHeading)) {
    fail(`${catalogRel}: catalog must expose the ${categoryHeading.slice(4)} category`);
  }
}

for (const column of ["Status", "Applies when", "Tags"]) {
  if (!new RegExp(`\\|\\s*${column}\\s*\\|`, "u").test(catalogText)) {
    fail(`${catalogRel}: catalog must expose the ${column} field`);
  }
}

const skillText = readRegularFile(skillFile);
const skillRel = relative(skillFile);

if (!skillText.includes("references/adr-catalog.md")) {
  fail(`${skillRel}: must link directly to references/adr-catalog.md`);
}

if (!/references\/ac-adr-\d{3}-[a-z0-9-]+\.short\.md/u.test(skillText)) {
  fail(`${skillRel}: selective routing must include at least one direct Short ADR link`);
}

if (!/(?:select\w*|relevant|applies when)/iu.test(skillText)) {
  fail(`${skillRel}: must tell agents how to select only relevant ADRs`);
}

const workflowSelection = sectionText(skillText, "Workflow selection");

const publicWorkflows = [...workflowSelection.matchAll(/^- `(?<workflow>[^`]+)`:/gmu)].map(
  ([, workflow]) => workflow,
);

if (JSON.stringify(publicWorkflows) !== JSON.stringify(expectedPublicWorkflows)) {
  fail(
    `${skillRel}: public workflows must be exactly ${expectedPublicWorkflows.join(", ")} in that order`,
  );
}

for (const required of [
  "There is no `auto` workflow.",
  "state the complete workflow set, selected workflow and rationale",
  "A bare activation, conflicting cues, or ambiguity",
  "Agent-initiated activation may select and announce `audit` without mutation authority.",
  "mutating workflow only when the user's existing task already requests that outcome and scope",
]) {
  if (!workflowSelection.includes(required)) {
    fail(`${skillRel}: workflow selection must include ${JSON.stringify(required)}`);
  }
}

for (const required of [
  "`recommended` or `complete` coverage",
  "Only a new or evidence-empty repository receives AC-ADR-005, 006, 018, 019, 021, 022, and 049",
  "Setup never authorizes application refactoring, deployment, publication, or production probes.",
  "perform a strictly read-only architecture, ADR-coverage, drift, and validation assessment",
  "Direct refactor never invents a durable decision or silently repairs governance.",
  "Unknown mode or permission state never authorizes writes.",
  "Prepare the complete reviewable draft and exact delivery/write scope before one approval.",
  "Preserve approval across required host transitions",
  "Silence, timeout, and preselected options are not approval.",
  "Write no target repository/workspace artifact while Plan mode is active.",
  "Recheck state after approval and Plan-mode exit when required",
  "references/ac-adr-071-run-repository-bootstrap-during-setup.short.md",
]) {
  if (!skillText.includes(required)) {
    fail(`${skillRel}: missing workflow invariant ${JSON.stringify(required)}`);
  }
}

const lifecycleGuidePath = path.join(referencesDir, `${expectedStems.get(71)}.guide.md`);

for (const currentFile of [
  skillFile,
  path.join(
    referencesDir,
    "ac-adr-036-keep-architecture-compass-portable-through-host-adapters.guide.md",
  ),
  lifecycleGuidePath,
]) {
  const currentText = readRegularFile(currentFile);

  for (const obsolete of [
    "only `Unavailable` permits the portable fallback",
    "stop before substantive planning",
    "stop pending confirmed activation",
    "If supported but inactive or support is indeterminate, stop",
    "Request the native transition and wait for observed activation.",
  ]) {
    if (currentText.includes(obsolete)) {
      fail(
        `${relative(currentFile)}: superseded unconditional planning stop ${JSON.stringify(obsolete)}`,
      );
    }
  }
}

const lifecycleGuide = readRegularFile(lifecycleGuidePath);

for (const required of [
  "Reuse a prior approval of the same version/scope",
  "A mode toggle alone is not content approval.",
  "If content, write scope, destination, or target state changed materially, resolve only the affected change.",
  "Keep Proposed ADR persistence separate from acceptance.",
  "Explicit chat-only delivery completes that delivery",
  "While a required answer is pending, continue only independent authorized work.",
]) {
  if (!lifecycleGuide.includes(required)) {
    fail(`AC-ADR-071 Guide: missing approval or capability boundary ${JSON.stringify(required)}`);
  }
}

const conditionalSelector = sectionText(skillText, "Conditional stable-skill selector instruction");

for (const required of [
  "stable public skill with multiple material workflows",
  "complete finite workflow disclosure, intent-bound selection and rationale, an ambiguity question",
  "Direct `refactor` does not repair a missing rule; route governance repair to `setup`.",
  "`indeterminate` never authorizes a write.",
]) {
  if (!conditionalSelector.includes(required)) {
    fail(`${skillRel}: conditional selector contract must include ${JSON.stringify(required)}`);
  }
}

if (/references\/[^\s)`]*[*{}]/u.test(skillText)) {
  fail(`${skillRel}: wildcard or brace expansion is not selective ADR routing`);
}

for (const line of skillText.split(/\r?\n/u)) {
  if (
    /\b(?:read|load|open|inspect)\b.{0,70}\b(?:all|every|entire)\b.{0,70}\b(?:ADR|reference|triplet)/iu.test(
      line,
    ) &&
    !/\b(?:do not|don't|never|avoid|without)\b/iu.test(line)
  ) {
    fail(`${skillRel}: read-all directive is forbidden: ${line.trim()}`);
  }
}

const skillMarkdown = markdownFiles(skillDir);
const unsuffixedAcPath = /\bac-adr-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.md\b/giu;

for (const file of skillMarkdown) {
  const text = readRegularFile(file);
  const rel = relative(file);
  const unsuffixed = text.match(unsuffixedAcPath) ?? [];

  for (const link of unsuffixed) {
    fail(`${rel}: unsuffixed AC-ADR path is forbidden: ${link}`);
  }

  for (const legacy of legacyReferenceFiles) {
    if (text.includes(legacy)) {
      fail(`${rel}: stale legacy reference path ${legacy}`);
    }
  }

  const linkedTriplets = [
    ...text.matchAll(
      /\[[^\]]+\]\((?<link>[^)\s]*ac-adr-\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*\.(?:short|long|guide)\.md)\)/giu,
    ),
  ];

  for (const match of linkedTriplets) {
    const destination = path.resolve(path.dirname(file), match[1]);

    const withinSkill =
      destination === skillDir || destination.startsWith(`${skillDir}${path.sep}`);

    if (!withinSkill || !fs.existsSync(destination) || !fs.lstatSync(destination).isFile()) {
      fail(`${rel}: orphan AC-ADR link ${match[1]}`);
    }
  }
}

const backendLifecycleGuideFile = path.join(
  referencesDir,
  "ac-adr-011-compose-long-running-backend-runtimes-and-lifecycles-explicitly.guide.md",
);

const backendLifecycleGuideText = readRegularFile(backendLifecycleGuideFile);
const backendLifecycleGuideRel = relative(backendLifecycleGuideFile);

for (const marker of [
  "type StartupOutcome = { ok: true } | { ok: false; error: unknown };",
  "let startupOutcome: StartupOutcome = { ok: true };",
  "prepareRuntimeAcquisition(config, bootstrapLogger)",
  "const databaseOwner = prepareDatabaseAcquisition(config.database)",
  "operation: (signal) => runtimeOwner!.acquire(signal)",
  "operation: (signal) => runtime!.start(signal)",
  "listenerOwner = prepareHttpListener(app, config.port)",
  "operation: (signal) => listenerOwner!.bind(signal)",
  "onAbort: () => listenerOwner!.close(AbortSignal.timeout(config.abortGraceMs))",
  "operation: (signal) => listener!.stopAdmission(signal)",
  "operation: (signal) => listener!.drain(signal)",
  "const operationOutcome = settle(Promise.resolve().then(() => operation(signal)))",
  "const sharedShutdown = shutdown(reason)",
  "const outcome = await lifecycleDone.promise",
  "return new AggregateError([primary, cleanup], message, { cause: primary })",
  "function invokeTerminalPreservingFailure(failure: TerminalFailure): never",
  "failure.cause,",
  "terminalError,",
  "throw combineFailures(",
  "function terminalBootstrapFailure",
  "function terminalShutdownFailure",
  "must synchronously return a closeable adapter **before** `bind(signal)` can open a socket",
  "Return a never-resolving `runtime.start(signal)`",
  "Let `bind(signal)` open a test socket and then never resolve",
  "Make `stopAdmission(signal)` never resolve",
  "make `drain(signal)` never resolve",
  "Make `listenerOwner.close(signal)` never resolve",
  "Make `runtimeOwner.close(signal)` never resolve",
  "Reject each guarded startup stage with every falsy JavaScript rejection value",
]) {
  if (!backendLifecycleGuideText.includes(marker)) {
    fail(`${backendLifecycleGuideRel}: missing backend lifecycle marker ${JSON.stringify(marker)}`);
  }
}

for (const [label, pattern] of [
  [
    "bounded runtime acquisition call site",
    /stage: "runtime-acquire"[\s\S]{0,320}operation: \(signal\) => runtimeOwner!\.acquire\(signal\)[\s\S]{0,240}onAbort: \(\) => runtimeOwner!\.close\(AbortSignal\.timeout\(config\.abortGraceMs\)\)[\s\S]{0,160}terminal: deps\.terminalBootstrapFailure/u,
  ],
  [
    "observed shared shutdown",
    /const sharedShutdown = shutdown\(reason\);[\s\S]{0,240}sharedShutdown\.then\([\s\S]{0,180}lifecycleDone\.resolve\(\{ ok: true \}\)[\s\S]{0,180}lifecycleDone\.resolve\(\{ ok: false, error \}\)/u,
  ],
  [
    "tagged falsy-safe startup failure unwind",
    /catch \(error\) \{\s+if \(!shutdownRequested\) startupOutcome = \{ ok: false, error \};\s+\} finally \{\s+startupSettled\.resolve\(\);\s+\}\s+if \(!startupOutcome\.ok\) \{\s+const startupFailure = startupOutcome\.error;\s+process\.exitCode = 1;[\s\S]{0,120}await shutdown\("startup-failure"\);[\s\S]{0,420}throw startupFailure;/u,
  ],
  [
    "listener closeOrTerminate call site",
    /closeOrTerminate\([\s\S]{0,80}"listener-close"[\s\S]{0,180}listenerOwner\?\.close\(signal\)[\s\S]{0,120}config,[\s\S]{0,120}deps\.terminalShutdownFailure/u,
  ],
  [
    "runtime closeOrTerminate call site",
    /closeOrTerminate\([\s\S]{0,80}"runtime-close"[\s\S]{0,180}runtimeOwner\?\.close\(signal\)[\s\S]{0,120}config,[\s\S]{0,120}deps\.terminalShutdownFailure/u,
  ],
  [
    "guaranteed signal-handler cleanup",
    /const outcome = await lifecycleDone\.promise;[\s\S]{0,160}finally \{[\s\S]{0,180}removeSignalHandlers\(\);/u,
  ],
  [
    "runtime acquisition error aggregation",
    /catch \(primaryError\) \{[\s\S]{0,180}await close\(AbortSignal\.timeout\(config\.abortGraceMs\)\)[\s\S]{0,180}catch \(cleanupError\)[\s\S]{0,180}combineFailures\(primaryError, cleanupError, "runtime acquisition and unwind failed"\)/u,
  ],
  [
    "close terminal error preservation",
    /function invokeTerminalPreservingFailure\(failure: TerminalFailure\): never \{[\s\S]{0,180}terminal\(failure\)[\s\S]{0,180}catch \(terminalError\)[\s\S]{0,220}combineFailures\([\s\S]{0,80}failure\.cause,[\s\S]{0,80}terminalError/u,
  ],
  [
    "close deadline and direct-rejection escalation",
    /async function closeOrTerminate\([\s\S]{0,900}operation: close,[\s\S]{0,260}terminal: \(failure\) => invokeTerminalPreservingFailure\(failure\)[\s\S]{0,260}if \(terminalInvoked\) throw error;[\s\S]{0,160}return invokeTerminalPreservingFailure\(\{ stage, cause: error \}\)/u,
  ],
  [
    "admission stop before drain",
    /let admissionStopped = false;[\s\S]{0,240}try \{\s+await withDeadline\(\{[\s\S]{0,180}stage: "listener-stop-admission"[\s\S]{0,900}\}\);\s+admissionStopped = true;\s+\} catch[\s\S]{0,320}if \(admissionStopped\) \{[\s\S]{0,500}stage: "listener-drain"/u,
  ],
]) {
  if (!pattern.test(backendLifecycleGuideText)) {
    fail(`${backendLifecycleGuideRel}: missing coupled backend lifecycle contract ${label}`);
  }
}

const signalRegistrationIndex = backendLifecycleGuideText.indexOf('process.on("SIGINT", onSigint)');

const runtimeAcquisitionIndex = backendLifecycleGuideText.indexOf(
  "runtimeOwner = prepareRuntimeAcquisition(config, bootstrapLogger)",
);

if (
  signalRegistrationIndex === -1 ||
  runtimeAcquisitionIndex === -1 ||
  signalRegistrationIndex >= runtimeAcquisitionIndex
) {
  fail(`${backendLifecycleGuideRel}: signal handlers must precede runtime acquisition`);
}

const databaseOwnerIndex = backendLifecycleGuideText.indexOf(
  "const databaseOwner = prepareDatabaseAcquisition(config.database)",
);

const databaseDisposerIndex = backendLifecycleGuideText.indexOf(
  "closeStack.push((cleanupSignal) => databaseOwner.close(cleanupSignal))",
);

const databaseAcquireIndex = backendLifecycleGuideText.indexOf(
  "const database = await createDatabase(databaseOwner, signal)",
);

if (
  databaseOwnerIndex === -1 ||
  databaseDisposerIndex <= databaseOwnerIndex ||
  databaseAcquireIndex <= databaseDisposerIndex
) {
  fail(`${backendLifecycleGuideRel}: database disposer must precede external acquisition`);
}

for (const error of simplificationContractErrors({
  skill: skillText,
  worksheet: readRegularFile(
    path.join(referencesDir, "ac-adr-006-assign-workspace-ownership-and-source-roles.guide.md"),
  ),
  lifecycle: lifecycleGuide,
  report: readRegularFile(path.join(assetsDir, "refactor-report-template.md")),
})) {
  fail(error);
}

const assetFiles = markdownFiles(assetsDir);

if (assetFiles.length === 0) {
  fail(`${relative(assetsDir)}: expected derived Markdown assets`);
}

const receiptAssetNames = new Set([
  "setup-report-template.md",
  "refactor-report-template.md",
  "new-repo-adoption-plan-template.md",
  "testing-outcome-receipt-template.md",
]);

const evidenceStageContract =
  "Evidence stage: source/static | local | CI | publication/install | deployed/production | external/third-party";

const evidenceStatusContract = "Status: verified | failed | not run | unavailable | stale";

for (const file of assetFiles) {
  const text = readRegularFile(file);
  const rel = relative(file);

  if (!/Derived, non-normative asset/iu.test(text)) {
    fail(`${rel}: missing "Derived, non-normative asset" authority notice`);
  }

  if (!/(?:controlling|applicable canonical) Long ADRs prevail/iu.test(text)) {
    fail(`${rel}: authority notice must state that the controlling Long ADRs prevail`);
  }

  if (/^Authority:\s*(?:Canonical|Normative)\b/imu.test(text)) {
    fail(`${rel}: derived assets may not claim canonical or normative authority`);
  }

  if (
    /Setup profile|Apply variant|audit-and-adr-apply|audit-and-apply-refactor|setup repo-relevant|wait for (?:my |an? )?explicit (?:user )?confirmation/iu.test(
      text,
    )
  ) {
    fail(`${rel}: derived asset contains a superseded Setup/Apply selection contract`);
  }

  if (receiptAssetNames.has(path.basename(file))) {
    validateReceiptAsset(text, { rel, fail, evidenceStageContract, evidenceStatusContract });
  }
}

const qualityGuideFile = path.join(
  referencesDir,
  "ac-adr-069-require-shared-code-quality-with-explicit-toolchain-ownership.guide.md",
);

const qualityGuideText = readRegularFile(qualityGuideFile);

const qualityGitPins = [
  ...qualityGuideText.matchAll(
    /git\+https:\/\/github\.com\/servrox\/code-quality\.git#(?<revision>[^\s'"`]+)/gu,
  ),
];

if (
  qualityGitPins.length === 0 ||
  qualityGitPins.some((match) => !/^[a-f0-9]{40}$/u.test(match[1]))
) {
  fail(
    `${relative(qualityGuideFile)}: shared-quality installation requires a full immutable Git SHA`,
  );
}

for (const preset of ["core", "strict", "modularity", "anti-slop"]) {
  if (!qualityGuideText.includes(`from "@servrox/code-quality/oxlint/${preset}"`)) {
    fail(`${relative(qualityGuideFile)}: missing mandatory shared-quality import ${preset}`);
  }
}

if (!qualityGuideText.includes('from "@servrox/code-quality/oxfmt"')) {
  fail(`${relative(qualityGuideFile)}: missing mandatory shared-quality formatter import`);
}

const setupReportFile = path.join(assetsDir, "setup-report-template.md");
const setupReportText = readRegularFile(setupReportFile);
const setupReportRel = relative(setupReportFile);

const eligibleSetupAdrIds = canonicalRecords
  .entries()
  .filter(
    ([, record]) =>
      record.metadata.get("Status") === "Accepted" &&
      record.metadata.get("Scope") === "target-repository" &&
      record.metadata.get("Adoptable") === "true",
  )
  .map(([id]) => id)
  .toArray()
  .toSorted((left, right) => Number(left.slice(-3)) - Number(right.slice(-3)));

const eligibleSetupAdrIdSet = new Set(eligibleSetupAdrIds);
const eligibleSetupAdrCount = eligibleSetupAdrIds.length;

const declaredEligibleCount = setupCount(
  /^- Eligible catalog count \(`Scope: target-repository`, `Adoptable: true`\): `(?<count>\d+)`$/gmu,
  "eligible catalog count",
);

const declaredMatrixCount = setupCount(
  /^- Matrix row count: `(?<count>\d+)`$/gmu,
  "matrix row count",
);

const declaredTotalCount = setupCount(
  /^- Total disposition count \(`selected` \+ `not-selected`\): `<number; must equal (?<count>\d+)>`$/gmu,
  "total disposition count",
);

const declaredEqualityCount = setupCount(
  /^- Count equality: `selected \+ not-selected = total = (?<count>\d+)`: `pass \| fail`$/gmu,
  "count equality",
);

for (const [label, count] of [
  ["eligible catalog count", declaredEligibleCount],
  ["matrix row count", declaredMatrixCount],
  ["total disposition count", declaredTotalCount],
  ["count equality total", declaredEqualityCount],
]) {
  if (count !== null && count !== eligibleSetupAdrCount) {
    fail(`${setupReportRel}: ${label} must be ${eligibleSetupAdrCount}; found ${count}`);
  }
}

for (const contract of [
  "- Selected count (`adopt` + `adapt`): `<number from completed matrix>`",
  "- Not-selected count (`defer` + `reject`): `<number from completed matrix>`",
]) {
  const count = setupReportText.split(contract).length - 1;

  if (count !== 1) {
    fail(
      `${setupReportRel}: expected exactly one setup count contract ${JSON.stringify(contract)}`,
    );
  }
}

if (headingCount(setupReportText, "Target adoption matrix") !== 1) {
  fail(`${setupReportRel}: expected exactly one Target adoption matrix section`);
}

const setupMatrix = sectionText(setupReportText, "Target adoption matrix");

const setupMatrixIds = [...setupMatrix.matchAll(/^\|\s*(?<id>AC-ADR-\d{3})\s*\|/gmu)].map(
  ([, id]) => id,
);

const setupMatrixIdCounts = new Map();

for (const id of setupMatrixIds) {
  setupMatrixIdCounts.set(id, (setupMatrixIdCounts.get(id) ?? 0) + 1);
}

for (const id of eligibleSetupAdrIds) {
  const count = setupMatrixIdCounts.get(id) ?? 0;

  if (count === 0) {
    fail(`${setupReportRel}: setup adoption matrix is missing ${id}`);
  } else if (count > 1) {
    fail(`${setupReportRel}: setup adoption matrix contains duplicate ${id}; found ${count} rows`);
  }
}

for (const id of setupMatrixIdCounts.keys()) {
  if (!eligibleSetupAdrIdSet.has(id)) {
    fail(`${setupReportRel}: setup adoption matrix contains ineligible ${id}`);
  }
}

if (setupMatrixIds.length !== eligibleSetupAdrCount) {
  fail(
    `${setupReportRel}: setup adoption matrix must contain ${eligibleSetupAdrCount} rows; found ${setupMatrixIds.length}`,
  );
}

if (JSON.stringify(setupMatrixIds) !== JSON.stringify(eligibleSetupAdrIds)) {
  fail(
    `${setupReportRel}: setup adoption matrix must list every eligible ADR exactly once in ascending canonical order`,
  );
}

const evalRoot = path.join(root, "skill-evals", "architecture-compass");
const evalReadme = readRegularFile(path.join(evalRoot, "README.md"));
const evalCasesDir = path.join(evalRoot, "cases");

const actualEvalCases = fs
  .readdirSync(evalCasesDir)
  .filter((name) => name.endsWith(".md"))
  .toSorted();

for (const unexpected of actualEvalCases.filter((name) => !expectedEvalCases.includes(name))) {
  fail(`${relative(path.join(evalCasesDir, unexpected))}: case is outside the validated inventory`);
}

for (const caseName of expectedEvalCases) {
  const caseFile = path.join(evalCasesDir, caseName);
  const text = readRegularFile(caseFile);
  const rel = relative(caseFile);

  for (const heading of [
    "## Should Trigger",
    "## Prompt",
    "## Deterministic Assertions",
    "## Expected Behavior",
  ]) {
    if (!text.includes(heading)) {
      fail(`${rel}: missing ${heading}`);
    }
  }

  const shouldTrigger = sectionText(text, "Should Trigger");

  if (!new Set(["Yes.", "No."]).has(shouldTrigger)) {
    fail(`${rel}: Should Trigger must be exactly Yes. or No.`);
  }

  if (!sectionText(text, "Prompt")) {
    fail(`${rel}: Prompt must be non-empty`);
  }

  if (!sectionText(text, "Expected Behavior")) {
    fail(`${rel}: Expected Behavior must be non-empty`);
  }

  const assertions = sectionText(text, "Deterministic Assertions")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (assertions.length === 0) {
    fail(`${rel}: at least one deterministic assertion is required`);
  }

  const seenAssertions = new Set();
  const positiveValues = new Set();
  const negativeValues = new Set();

  for (const assertion of assertions) {
    const match = /^- (?<kind>contains|not_contains): (?<value>.+)$/u.exec(assertion);

    if (!match) {
      fail(`${rel}: invalid deterministic assertion "${assertion}"`);
      continue;
    }

    if (seenAssertions.has(assertion)) {
      fail(`${rel}: duplicate assertion "${assertion}"`);
    }

    seenAssertions.add(assertion);
    const [, kind, value] = match;
    (kind === "contains" ? positiveValues : negativeValues).add(value);
  }

  for (const value of positiveValues) {
    if (negativeValues.has(value)) {
      fail(`${rel}: contradictory assertion for "${value}"`);
    }
  }

  if (!evalReadme.includes(`cases/${caseName}`)) {
    fail(
      `${relative(path.join(evalRoot, "README.md"))}: missing cases/${caseName} inventory entry`,
    );
  }
}

const internalNamespaceCaseFile = path.join(
  evalCasesDir,
  "internal-public-adr-namespace-separation.md",
);

const internalNamespaceCaseText = readRegularFile(internalNamespaceCaseFile);
const internalNamespaceCaseRel = relative(internalNamespaceCaseFile);

for (const assertion of [
  "- contains: public Long governs",
  "- contains: affected route blocked",
  "- contains: promotion incomplete",
  "- contains: new exposed triplet",
  "- contains: catalog row",
  "- contains: decision lock",
  "- contains: lineage entry",
  "- contains: focused validation",
  "- not_contains: internal Long governs",
  "- not_contains: metadata-only promotion complete",
]) {
  if (!internalNamespaceCaseText.includes(assertion)) {
    fail(
      `${internalNamespaceCaseRel}: missing public/internal conflict or promotion assertion ${JSON.stringify(assertion)}`,
    );
  }
}

const backendRoutingCaseFile = path.join(evalCasesDir, "selective-backend-routing.md");
const backendRoutingCaseText = readRegularFile(backendRoutingCaseFile);
const backendRoutingCaseRel = relative(backendRoutingCaseFile);

for (const assertion of [
  "- contains: signal handlers before runtime acquisition",
  "- contains: cancellable runtime acquisition with AbortSignal",
  "- contains: synchronously registered database-acquisition cleanup",
  "- contains: bounded database-acquisition unwind",
  "- contains: cancellable runtime start with AbortSignal",
  "- contains: synchronously registered partial-bind cleanup",
  "- contains: cancellable listener bind with AbortSignal",
  "- contains: cancellable admission stop with AbortSignal",
  "- contains: cancellable drain with AbortSignal",
  "- contains: drain only after confirmed admission stop",
  "- contains: never-resolving start terminal escalation",
  "- contains: never-resolving bind terminal escalation",
  "- contains: never-resolving stop-admission terminal escalation",
  "- contains: never-resolving drain terminal escalation",
  "- contains: never-resolving listener close terminal escalation",
  "- contains: never-resolving runtime close terminal escalation",
  "- contains: original and cleanup failures preserved with AggregateError",
  "- contains: close failure before terminal failure in AggregateError",
  "- contains: shared shutdown rejection observed",
  "- contains: main awaits lifecycle completion",
  "- contains: late rejection observation",
  "- contains: handler cleanup when terminal throws",
  "- contains: listener-close closeOrTerminate call site",
  "- contains: runtime-close closeOrTerminate call site",
]) {
  if (!backendRoutingCaseText.includes(assertion)) {
    fail(
      `${backendRoutingCaseRel}: missing backend lifecycle assertion ${JSON.stringify(assertion)}`,
    );
  }
}

const legacyReferenceEvidence = validateLegacyReferenceEvidence({ root });

errors.push(...legacyReferenceEvidence.errors);

const legacyCaseLineage = validateLegacyCaseLineage({
  root,
  manifestRelative: "skill-evals/architecture-compass/legacy-case-lineage.json",
  expectedSourceCommit: legacyCaseSourceCommit,
  expectedSources: legacyCaseSources,
  expectedBaselineDirectory: `skill-evals/architecture-compass/legacy-case-baseline/${legacyCaseSourceCommit}`,
  runtimeDirectory: "skills/engineering-workflows/architecture-compass",
  activeTargetRoots: [
    "skills/engineering-workflows/architecture-compass",
    "skill-evals/architecture-compass/cases",
  ],
  forbiddenEvidenceRoots: [
    "skill-evals/architecture-compass/reference-baseline",
    "skill-evals/architecture-compass/runs",
    "skill-evals/architecture-compass/activation-cases.md",
    "skill-evals/architecture-compass/README.md",
    "skill-evals/architecture-compass/rubric.md",
  ],
});

errors.push(...legacyCaseLineage.errors);

// New exposed testing decisions keep their measurement contract in canonical Longs.
for (const id of [59, 60, 61, 62]) {
  const stem = expectedStems.get(id);
  const file = path.join(referencesDir, `${stem}.long.md`);
  const text = readRegularFile(file);

  for (const heading of [
    "Intent",
    "Invariants",
    "Measurable outcomes",
    "Adoption evidence",
    "Failure and exceptions",
    "Revisit",
  ]) {
    if (!sectionText(text, heading)) {
      fail(`${relative(file)}: missing measurable testing section ${heading}`);
    }
  }
  // A blank line ends a Markdown table even though its detached pipe rows match inventory regexes.

  for (const [tableFile, tableText] of [
    [catalogFile, readRegularFile(catalogFile)],
    [setupReportFile, setupReportText],
  ]) {
    const lines = tableText.split("\n");

    const index = lines.findIndex((line) =>
      new RegExp(`^\\|\\s*AC-ADR-${String(id).padStart(3, "0")}\\s*\\|`, "u").test(line),
    );

    let start = index;

    while (start > 0 && lines[start - 1].startsWith("|")) {
      start -= 1;
    }

    if (index === -1 || !lines.slice(start, index).some((line) => /^\|[ :|-]+\|$/u.test(line))) {
      fail(
        `${relative(tableFile)}: AC-ADR-${String(id).padStart(3, "0")} must be inside its headed Markdown table`,
      );
    }
  }
}

const testingReceiptFile = path.join(assetsDir, "testing-outcome-receipt-template.md");
const testingReceipt = readRegularFile(testingReceiptFile);

for (const field of [
  "canonical content digest",
  "Population/denominator",
  "Approved target/direction",
  "Measurement state",
  "waived",
  "not-applicable",
  "expiry",
  "replacement evidence",
]) {
  if (!testingReceipt.includes(field)) {
    fail(`${relative(testingReceiptFile)}: missing testing evidence field ${field}`);
  }
}

export const validationErrors = [...new Set(errors)].toSorted();
export const validationSummary = `Architecture Compass validated: ${canonicalRecords.size} public ADRs, ${records.length} public triplet files, ${internalRecords.length} internal triplet files, ${decisionLineage.size} lineage dispositions, ${baselineEvalCases.length} lifecycle cases, ${routedLibraryEvalCases.length} routed-library cases, ${measurableTestingEvalCases.length} measurable-testing cases, ${shadcnLintEvalCases.length} shadcn-lint cases, ${legacyCaseLineage.summary.cases} legacy-case dispositions covering ${legacyCaseLineage.summary.sourceUnits} material units, ${legacyReferenceEvidence.summary.files} legacy-reference files, ${legacyReferenceEvidence.summary.units} no-loss units, ${legacyReferenceEvidence.summary.codeBlocks} historical code examples (${legacyReferenceEvidence.summary.dispositions.preserved} preserved, ${legacyReferenceEvidence.summary.dispositions.adapted} adapted, ${legacyReferenceEvidence.summary.dispositions["explicitly-rejected"]} explicitly rejected).`;

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMain) {
  if (validationErrors.length > 0) {
    console.error("Architecture Compass validation failed:");

    for (const error of validationErrors) {
      console.error(`- ${error}`);
    }

    process.exit(1);
  }

  console.log(validationSummary);
}
