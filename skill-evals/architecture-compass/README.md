# Architecture Compass Evals

This folder stores maintainer regression and release evidence for the public `architecture-compass` skill. Historical promotion evidence remains under `runs/`; dated summaries must distinguish static, local, CI, publication, deployed, and external proof.

## Eval Contract

Passing behavior must:

- expose exactly `setup`, `audit`, `refactor`, `plan-refactor`, and `plan-run-refactor`, with no recursive `auto` workflow;
- state the task-derived selection and rationale and proceed when intent and authority are clear, while asking on bare or materially ambiguous activation;
- limit agent-initiated selection to a relevant read-only audit unless the user's existing request authorizes the mutating outcome and scope;
- use setup coverage `recommended` or `complete`, applying the seven-decision foundation only to new or evidence-empty repositories;
- keep audit strictly read-only and prevent direct refactor from inventing durable decisions or repairing governance;
- repeat authorized simplification through complete inventory passes, qualify library/shared-code equivalence, count all handwritten additions, and distinguish supported convergence from blocked or incomplete work;
- treat AC-ADR-065 as an optional adoptable target policy, record local mapping/authorized hosts/prerequisite gaps, and keep installed, configured, active/trusted, processing-authorized, current-inventory, and qualified states distinct;
- audit adopted Jev policies from existing evidence without provider requests or repair, preserve native fallback with visible unmet obligations, and require fresh exact host/runtime/configuration/model/reasoning evidence for qualification;
- respect active/explicitly requested native Plan, continue permitted no-write planning with inactive, unavailable, declined, or indeterminate controls, reuse unchanged content/write approval, exit active Plan before writes, and recheck state before execution; unknown control state blocks only an action that depends on resolving that state;
- distinguish execution-host control evidence from target runtime and actual permission; unknown evidence permits no writes and does not invent transition commands;
- distinguish ChatGPT web Chat/Work from Codex web: only an observed inactive
  Codex web `/plan` may receive the Codex `$` handoff. Missing evidence remains
  `Indeterminate` while read-only discovery continues; explicit `unknown`
  surface or experience values block host-specific actions that depend on them,
  and a positive no-control enumeration permits fallback;
- route from `references/adr-catalog.md` to Short variants first, then load only applicable canonical Long ADRs and optional Guides;
- preserve accepted local ADR identity and history, use repository-native provider mapping, and keep skill-runtime ADRs outside target adoption matrices;
- rank architecture evidence through AC-ADR-046 independently from operational authority and stop the affected scope when same-rank accepted decisions conflict;
- preserve current Next.js request, hydration, query-key, retry/reset, validated-write, and realtime lifecycle patterns across AC-ADR-008/009/010/017;
- preserve conditional backend runtime/configuration and target-dependent source-placement mechanics without turning examples into universal stack or layout defaults;
- reconcile complete setup matrices, legacy input routing, refactor reports, and validation receipts without missing or duplicate fields;
- add the generic intent-bound selector instruction only during setup when evidence proves a stable public skill repository with multiple material workflows; audit only reports it;
- preserve permission, protected-state, risk-based validation, receipt-reuse, portability, host-metadata, public-skill reuse, and evidence-stage boundaries;
- use AC-ADR-050 semantic receipt markers as redundant cues without marking informational, skipped, unavailable, stale, or failed work as verified;
- select a capability-aware `plain` or `enhanced` final-receipt profile, with `interactive` kept as a separate transient progress adapter, without changing the underlying evidence contract;
- keep final receipts meaningful without emoji, color, Unicode width, ANSI, or cursor support, and keep initial activation output compact and host-neutral;
- compare formatting overhead against the same semantic receipt, separating model-token cost from renderer bytes/lines without imposing a decorative hard budget;
- reject host-wrong persistence instructions, preserve repository-native durable artifacts, and report an indeterminate or blocked write path rather than silently writing another host's file;
- keep internal Architecture Compass implementation ADRs in a separately validated namespace, out of the public catalog and target adoption matrix, while routing generalized behavior through exposed ADR triplets; and
- produce public-safe output without private paths, source names, secrets, or unsupported completion claims.

## Eval Artifacts

- `activation-cases.md`: activation and intent-routing examples.
- `rubric.md`: quality and lifecycle hard gates.
- `cases/`: focused text-only cases with deterministic assertions. These define expected behavior; structural validation does not execute model conversations or establish native UI behavior.
- [`legacy-case-lineage.json`](legacy-case-lineage.json): machine-checked disposition and material-expectation mapping for the ten cases removed from the reviewed HEAD snapshot.
- `legacy-case-baseline/1d454f06375f3b74ba506fef54b664a2517674c0/`: byte-locked source copies outside the installed skill payload.
- `runs/YYYY-MM-DD-summary.md`: dated evidence only after the named checks actually ran.

The owning validator binds the lineage to the exact staged-deletion path set and independent HEAD SHA-256 values. Every legacy assertion and expected-behavior bullet maps exactly once to an existing target heading and marker; missing, duplicate, unknown, drifted, or leaked evidence fails validation.

Focused workflow and lifecycle cases:

- `cases/plan-inactive-conversation.md`
- `cases/approval-reused-after-transition.md`
- `cases/approval-still-active.md`
- `cases/native-final-approval-scope.md`
- `cases/approval-target-drift.md`
- `cases/approval-bounded-revision.md`
- `cases/planning-chat-only.md`
- `cases/async-question-no-consent.md`
- `cases/mode-toggle-not-approval.md`

- `cases/clear-setup-intent.md`
- `cases/clear-audit-intent.md`
- `cases/clear-bounded-refactor-intent.md`
- `cases/simplification-converged-passes.md`
- `cases/simplification-library-compatibility.md`
- `cases/simplification-accounting.md`
- `cases/simplification-shared-boundaries.md`
- `cases/simplification-proof-failure.md`
- `cases/simplification-audit-authority.md`
- `cases/clear-plan-refactor-intent.md`
- `cases/clear-plan-run-refactor-intent.md`
- `cases/ambiguous-workflow-selection.md`
- `cases/agent-initiated-audit-authority.md`
- `cases/setup-coverage-matrix.md`
- `cases/setup-repository-bootstrap.md`
- `cases/audit-strict-read-only.md`
- `cases/refactor-governance-boundary.md`
- `cases/plan-mode-lifecycle.md`
- `cases/plan-mode-unavailable-fallback.md`
- `cases/plan-mode-indeterminate-stop.md`
- `cases/plan-mode-declined-stop.md`
- `cases/chatgpt-plan-live-incident-replay.md`
- `cases/chatgpt-plan-product-label-only.md`
- `cases/chatgpt-plan-missing-slash-not-unavailable.md`
- `cases/chatgpt-plan-goal-and-plan-skill.md`
- `cases/chatgpt-plan-nonslash-native-control.md`
- `cases/chatgpt-plan-mobile-indeterminate.md`
- `cases/chatgpt-plan-observed-slash-handoff.md`
- `cases/chatgpt-plan-none-proven-unavailable.md`
- `cases/chatgpt-plan-observed-control-state-unknown.md`
- `cases/chatgpt-plan-web-slash-control.md`
- `cases/chatgpt-plan-codex-web-observed-slash-handoff.md`
- `cases/chatgpt-plan-codex-web-observed-inline-handoff.md`
- `cases/chatgpt-plan-busy-composer-wait.md`
- `cases/chatgpt-plan-active-busy-composer.md`
- `cases/chatgpt-plan-active-enforcement-unknown.md`
- `cases/chatgpt-plan-active-enforcement-enforced.md`
- `cases/chatgpt-plan-active-enforcement-writable.md`
- `cases/chatgpt-plan-desktop-standalone-transition.md`
- `cases/chatgpt-plan-codex-web-indeterminate.md`
- `cases/chatgpt-plan-codex-web-none-proven-unavailable.md`
- `cases/chatgpt-plan-official-docs-only-indeterminate.md`
- `cases/chatgpt-plan-unknown-surface-indeterminate.md`
- `cases/chatgpt-plan-unknown-experience-indeterminate.md`
- `cases/plan-run-state-recheck.md`
- `cases/conflicting-adrs-stop.md`
- `cases/stack-deviation-routing.md`
- `cases/approved-decision-no-implementation.md`
- `cases/plan-refactor-save-only-persistence.md`
- `cases/direct-write-permission-gate.md`
- `cases/reentry-material-drift.md`
- `cases/audit-and-pr-review-routing.md`

Focused routed-library cases:

- `cases/simplification-existing-capabilities.md`
- `cases/simplification-contract-mismatch.md`
- `cases/simplification-coverage-and-drift.md`
- `cases/simplification-honest-metrics-and-stop.md`
- `cases/adr-catalog-short-first-inventory.md`
- `cases/selective-frontend-routing.md`
- `cases/nextjs-request-routing.md`
- `cases/nextjs-query-write-lifecycle.md`
- `cases/selective-backend-routing.md`
- `cases/source-placement-parity.md`
- `cases/cross-category-adr-routing.md`
- `cases/legacy-input-routing.md`
- `cases/instruction-adr-authority-conflict.md`
- `cases/setup-adoptable-only.md`
- `cases/jev-policy-adoption-prerequisites.md`
- `cases/jev-policy-audit-read-only.md`
- `cases/stale-subagent-reconciliation.md`
- `cases/evidence-stage-claim-limits.md`
- `cases/invalid-missing-triplet.md`
- `cases/invalid-id-collision.md`
- `cases/invalid-metadata-drift.md`
- `cases/invalid-decision-drift.md`
- `cases/invalid-catalog-orphan.md`
- `cases/invalid-legacy-link.md`
- `cases/repo-native-adr-mapping-and-split.md`
- `cases/adr-deviation-warning-stop.md`
- `cases/host-instruction-conventions.md`
- `cases/setup-target-selector-instruction.md`
- `cases/audit-target-selector-report-only.md`
- `cases/portability-taxonomy.md`
- `cases/host-metadata-gating.md`
- `cases/worktree-parallelism-gate.md`
- `cases/worktrunk-installed-reuse.md`
- `cases/worktrunk-missing-choice.md`
- `cases/worktrunk-unusable-tool.md`
- `cases/worktrunk-path-and-hook-conflicts.md`
- `cases/worktrunk-harness-alignment.md`
- `cases/public-skill-reuse-consent.md`
- `cases/opinionated-stack-profile-selection.md`
- `cases/proportional-planning-evidence.md`
- `cases/risk-proportional-validation-matrix.md`
- `cases/validation-evidence-reuse.md`
- `cases/refactor-report-receipt-completeness.md`
- `cases/semantic-status-marker-receipts.md`

Focused adaptive-output and governance-boundary cases:

- `cases/adaptive-presentation-profiles.md`
- `cases/receipt-accessibility-fallback.md`
- `cases/compact-initial-activation.md`
- `cases/formatting-overhead-comparison.md`
- `cases/host-wrong-persistence-surface.md`
- `cases/internal-public-adr-namespace-separation.md`

## Lifecycle Evaluation

Clear task intent is selection evidence, not a new approval. The skill exposes all five workflows, announces the matching route and rationale, and proceeds within the user's existing authority. Bare activation, conflicting cues, or ambiguity about outcome, scope, persistence, governance, or mutation authority requires a question. Selection never grants destructive, paid, irreversible, external, deployment, publication, production, or scope-expanding authority.

Plan cases are multi-turn. While native Plan mode is active, repository/workspace artifacts remain read-only. Respect an active or explicitly requested native mode and recommend it for substantial ambiguous work; inactive, missing, declined, or indeterminate controls alone do not stop safe discovery and conversation. Unknown state never permits writes. Preserve an unchanged approval across any required Plan exit and permission transition, then recheck target state before persistence. `plan-run-refactor` persists required governance and rechecks state before executing the unchanged approved plan. Product identity, missing commands, and unknown surface or experience never prove control absence or justify an invented transition. Native transition scenarios explicitly request that host control; ordinary planning cases do not require one.

Audit cases perform no repository, untracked, ignored, index, generated-artifact, install, or external mutation. Direct refactor is available only for bounded, reversible work fully governed by accepted local ADRs. Missing governance routes to setup; unresolved durable decisions or broad implementation route to a Plan workflow.

Routed-library cases use the catalog and Short variants for discovery, canonical Long variants for decisions, and Guides only for implementation help. Invalid-library cases are static negative contracts and never authorize repair of their fixture.

The 2026-09-08 adapter cases cover complete-record proven absence, separate native control and inline parsing evidence, busy composers, and independent read-only enforcement. Codex Spec Interviewer also covers refusal before capability evidence while preserving the earlier routing gate. Current lifecycle cases preserve control evidence without making its collection a prerequisite for safe planning. These are behavioral evaluation scenarios; static inventory validation does not execute live client turns.

## Evaluation verdicts

Case `contains` and `not_contains` entries are lexical diagnostics, not semantic verdicts. Review the response against Expected Behavior and the rubric before scoring: “Do not install Vitest” preserves the native-framework boundary even though it contains the diagnostic phrase “install Vitest”. Record lexical results and the semantic verdict separately with a short justification for differences. File inventory or structural validation proves that an evaluation contract exists; only an observed agent response supports a behavior verdict.

## Measurable testing evaluation

The fourteen scenario contracts below cover AC-ADR-059 through AC-ADR-062. They are static expectations; passing structural validation is not an agent-behavior run. The [executable qualification fixtures](fixtures/measurable-testing/README.md) exercise runtime, input discovery, isolation, aggregation, cache and measurement mechanisms outside the installed payload.

- `cases/testing-tiny-ts.md`
- `cases/testing-monorepo-cost.md`
- `cases/testing-bun-product.md`
- `cases/testing-runtime-fallback.md`
- `cases/testing-native-framework.md`
- `cases/testing-local-conflict.md`
- `cases/testing-public-validator.md`
- `cases/testing-file-inputs.md`
- `cases/testing-isolation-faults.md`
- `cases/testing-shard-faults.md`
- `cases/testing-cache-faults.md`
- `cases/testing-metric-truth.md`
- `cases/testing-selective-routing.md`
- `cases/testing-promotion-integrity.md`

## Tailwind design-system lint cases

These cases cover AC-ADR-063. Structural validation is not an executed agent
behavior or plugin-runtime pass. Required-concept assertions complement semantic
review of Expected Behavior; they do not classify a quoted unsafe suggestion as
an endorsement, nor prove correctness merely because keywords are present.

- `cases/shadcn-lint-default-profile.md`
- `cases/shadcn-lint-ownership-and-compatibility.md`
- `cases/shadcn-lint-staged-enforcement.md`
- `cases/shadcn-lint-discovery-and-freshness.md`
- `cases/shadcn-lint-component-and-evidence-boundaries.md`

## Portless local-development cases

These thirteen scenarios cover AC-ADR-066 applicability, migration preference,
technical exceptions, worktree identity and local decision authority, including
launcher-root identity, container reachability, first-install CA ownership and
OAuth callback constraints. They are static contracts, not executed agent turns
or Portless runtime tests.

- `cases/portless-compatible-default.md`
- `cases/portless-existing-routing-migration.md`
- `cases/portless-no-local-endpoint.md`
- `cases/portless-technical-exception.md`
- `cases/portless-worktree-collision.md`
- `cases/portless-local-adr-conflict.md`
- `cases/portless-launcher-root-identity.md`
- `cases/portless-container-reachability.md`
- `cases/portless-first-install-ca-ownership.md`
- `cases/portless-oauth-checkout-domains.md`
- `cases/portless-managed-host-preflight.md`
- `cases/portless-cross-service-proxy-loop.md`
- `cases/portless-static-alias-lifecycle.md`

The Compass contract regression entrypoint also executes the actual Guide Git
example in disposable repositories. `pnpm run qualify:portless-guide` separately
checks the Guide's two-service configuration with existing Portless 0.15.8 and
Node 24+ in an isolated Linux user/network namespace. It creates temporary state,
CA and loopback services (including the proxy's port-80 redirect), changes no host
trust/hosts files, and cleans up only its owned processes/state. Optional
`--portless-bin` selects an existing executable. Missing tools or version mismatch
fail without installing anything. The qualifier proves fixture HTTP/WebSocket,
TLS and alias lifecycle behavior; it does not qualify Vite, Docker, browser, OAuth
or native Windows integration. Source/static cases remain a separate evidence
stage from these executable checks.

The [isolated recipe qualification](fixtures/shadcn-lint/README.md) adds executed
plugin-runtime evidence for both linter examples. Run `pnpm run qualify:shadcn-lint`
after its frozen install. Keep its receipt separate from response-only scenario
evaluations and target adoption evidence. Semantic evaluation must distinguish
an unsafe recommendation from a quoted or negated warning; keyword presence alone
cannot establish that the agent endorsed the behavior.

## Simplification instruction regressions

`pnpm run validate:architecture-compass` also checks the optional shared worksheet
and its dispatch/report links. The owning pure contract checks reject 16 mutated
instruction variants covering routing, audit/planning authority, inventory,
version evidence, proof, convergence, accounting and scope boundaries. Run just
these checks with `bun --bun scripts/validation/architecture-compass/simplification-contract.test.mjs`.
They are structural regression evidence, not executed conversational cases or
proof of model quality. The synthetic simplification cases remain prospective.

## Worktrunk and harness alignment

The five Worktrunk cases above cover installed/absent/unusable tools, explicit
installation refusal versus no answer, existing and detached assignments,
configured/default external paths, hook trust and initial harness alignment.
The harness case separates matching, optional, conflicting, unverified and
saved-but-not-active configuration, including manual or authorized automation
through the authoritative owner/source.

These are prospective conversational cases. Inventory/structure validation does
not run them or qualify a native harness. The contract regressions additionally
mutate the amended provider Short/Long decisions and the matching repository
Short/Long decision together in a disposable copy. Their rejection establishes
that the narrowly approved lock refresh does not permit later decision drift;
it is not evidence of model behavior or OS sandbox enforcement.

## Shared quality policy successors

AC-ADR-074 and AC-ADR-075 preserve shared quality and the public-skill profile while moving adoption and execution to the Code Quality skill and npm package. These cases preserve the five workflows, local authority, the seven-decision foundation, consumer-owned scope and truthful migration/install/CI evidence. They are behavioral contracts until separately exercised; structural validation does not claim live-agent qualification.

- `cases/shared-quality-new-repository.md`
- `cases/shared-quality-existing-baseline.md`
- `cases/shared-quality-pure-non-js.md`
- `cases/shared-quality-mixed-language.md`
- `cases/shared-quality-local-conflict.md`
- `cases/shared-quality-audit-evidence.md`
- `cases/shared-quality-framework-scope.md`

### CI optimization contracts

- [CI optimization critical path](cases/ci-optimization-critical-path.md) covers AC-ADR-076 through AC-ADR-079, with AC-ADR-061 fail-closed proof. This is a static behavioral expectation, not live-agent or hosted qualification.

- [Preferred web stack compatibility](cases/preferred-web-stack-compatibility.md) covers AC-ADR-080 with version-aware selection, local governance and no unverified qualification.

### Web application decisions

- [Rendering by surface](cases/web-rendering-by-surface.md) covers AC-ADR-081.
- [Browser compute recovery](cases/web-compute-recovery.md) covers AC-ADR-082.
- [Blood and Vessel qualification](cases/web-runtime-trial.md) covers AC-ADR-083.
- [Service contract exposure](cases/web-contract-exposure.md) covers AC-ADR-084.
