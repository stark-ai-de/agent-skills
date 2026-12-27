# AC-ADR-071: Run Repository Bootstrap During Setup

ID: AC-ADR-071
Title: Run Repository Bootstrap During Setup
Status: Accepted
Date: 2026-12-03
Owner: stark-ai-de
Scope: skill-runtime
Category: governance
Tags: actions, setup, bootstrap, planning, approval
Applies when: Architecture Compass selects a workflow, manages approved planning, or sets up repository governance and defaults.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: AC-ADR-064
Superseded by: none
Guide verified: 2026-12-03
Gist: Preserve the planning lifecycle and generate authorized repository defaults during Setup.

Variants: [Short](ac-adr-071-run-repository-bootstrap-during-setup.short.md) · [Long, canonical](ac-adr-071-run-repository-bootstrap-during-setup.long.md) · **Guide**

This Guide is non-normative. The canonical Long decision controls. AC-ADR-064 is historical context.

## Activation routing

Expose the complete workflow set on every activation, plus the selected route and reason. Keep that announcement compact; the expanded receipt fields below are reference fields for material scope, state, or approval evidence, not questions to ask or a mandatory opening block:

```text
Available workflows: setup | audit | refactor | plan-refactor | plan-run-refactor
Selected: <workflow or unresolved>
Setup coverage: recommended | complete | not-applicable
Reason: <task evidence>
Write scope: <read-only or exact authorized paths>
Expected artifacts: <reports, ADRs, plan, receipts, code>
Planning capability: <Active | Available but inactive | Unavailable | Explicitly declined | Indeterminate | Not applicable; evidence>
Protected state: <staged, unstaged, untracked, ignored, external>
Separate approvals: <destructive, paid, deployment, publication, production, scope expansion>
```

Proceed after announcing the route when one workflow is supported by clear task intent and authority. Ask when the request is bare, contradictory, or ambiguous about outcome, scope, persistence, governance, or mutation. Do not introduce an `auto` label.

Use this routing table:

| Intent evidence                                                               | Route               |
| ----------------------------------------------------------------------------- | ------------------- |
| Establish or reconcile ADR governance                                         | `setup/recommended` |
| Review architecture, ADR coverage, drift, or risk                             | `audit`             |
| Produce a refactoring plan without execution                                  | `plan-refactor`     |
| Implement broad architecture work or resolve durable choices before execution | `plan-run-refactor` |
| Execute explicit bounded work under accepted local ADRs                       | `refactor`          |

## Legacy intent mapping

Older input labels do not add public workflows. Route them by requested outcome and current governance:

| Legacy intent                            | Current route                                                                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `setup-existing-repo`                    | `setup` with evidence-based coverage.                                                                                                    |
| `setup-new-repo` or `new-repo-bootstrap` | `setup`; application bootstrap remains a separate planned implementation.                                                                |
| `pr-review`                              | read-only `audit`.                                                                                                                       |
| `new-implementation`                     | bounded `refactor` when accepted ADRs govern the whole slice; otherwise `plan-run-refactor`.                                             |
| `docs-sync`                              | bounded `refactor` when accepted governance resolves the sync; otherwise the Plan workflow matching whether execution is requested.      |
| `stack-deviation`                        | bounded `refactor` when accepted governance resolves the deviation; otherwise the Plan workflow matching whether execution is requested. |

Preserve the current workflow name in reports and receipts so the compatibility mapping cannot become a hidden sixth workflow.

## Setup procedure

1. Inspect repository-native ADR, instruction, validation, receipt, and Git conventions without changing them.
2. For `recommended`, select only decisions supported by target evidence. If the repository is new or lacks architecture evidence, use AC-ADR-005, 006, 018, 019, 021, 022, and 049 as the initial candidate foundation.
3. For `complete`, evaluate every Accepted, adoptable target-repository AC-ADR and record `adopt`, `adapt`, `defer`, or `reject`.
4. Evaluate the [editing defaults](ac-adr-072-own-shared-editing-defaults-in-the-repository.short.md) and [Git defaults](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.short.md) using the fresh-target evidence and local acceptance rules in AC-ADR-071 Long. For first-run eligibility, compare existing starter paths to the shipped assets. Matching files can count as a partial initial scaffold without a prior receipt. Read both governing Long records and the Guides before writing an eligible file.
5. Allocate repository-native IDs without renumbering or rewriting accepted records. Split provider concerns when the target's one-decision-per-ADR convention requires it.
6. Record every `AC-ADR -> local ADR` mapping, non-selected disposition, conflict, deviation, and source evidence.
7. Bind accepted local ADRs through supported agent instructions and record the repository-native validation receipt location.
8. After verifying accepted local decisions or accepted equivalents for each governed file, inspect the path, its ancestors, Git ignore status, and authority. Copy the applicable starter asset verbatim for a target without evidenced overrides. If the file exists, preserve it. For safe new files, use an exclusive create operation. Create the missing README from verified repository identity and link its ADR index when applicable.
9. Read back the files, verify the expected Git attribute and ignore behavior, and record each file status and reason. Validate the governance artifacts and bootstrap outputs within the existing receipt. Application refactoring, deployment, production probes, and publication require separate authority.

For each disposition, `adapt` records the active target rule and its deviation from the provider candidate; `defer` records the trigger, owner, and resumption condition; and `reject` records the governing authority and rationale.

## Stable public workflow instruction check

Classify the generic intent-bound selector instruction as:

- `applicable`: target evidence proves a stable public skill repository with at least one skill exposing multiple material workflows;
- `not applicable`: target evidence proves that contract does not apply; or
- `indeterminate`: stability or workflow materiality cannot be established.

For Setup, preserve an equivalent target rule or add a generic instruction that requires finite disclosure, intent-bound selection, ambiguity fallback, and separate action approvals. Audit reports the classification only. `indeterminate` never writes. Do not copy this provider ADR ID into the target; map or create a repository-native decision only when target governance requires it.

## Audit procedure

Inspect repository evidence and report:

- applicable accepted ADRs, conflicts, missing coverage, and implementation drift;
- architecture boundaries, dependency direction, migration risk, and protected state;
- validation obligations, fresh reusable receipts, invalidated evidence, and claim limits; and
- the selector-instruction classification when applicable.

Audit creates no repository artifact, repairs no file, installs no tool, and performs no deployment, publication, production, or mutating environment probe.

## Refactor procedure

Use direct `refactor` only when accepted local ADRs already govern the complete bounded change and the user has authorized its write scope. Capture risk, proof obligations, evidence reuse, rollback, and stop conditions before mutation. Execute reversible slices, verify at the owning boundary, and stop on decision conflict, material drift, or required scope expansion.

If governance is missing, route to `setup`. If durable decisions or broad sequencing remain unresolved, route to `plan-refactor` or `plan-run-refactor`. Never silently combine those workflows under direct refactor.

### Iterative simplification

For authorized code reduction, use the shared [simplification loop](ac-adr-006-assign-workspace-ownership-and-source-roles.guide.md#simplification-loop). It combines complete inventory passes, exact-version contract checks, fixed-baseline accounting, owning-boundary proof, and explicit convergence or blocked-stop reporting. Apply it only within the selected workflow: audit remains read-only, planning does not authorize implementation, and execution remains bounded by accepted local decisions.

## Plan workflows

For both plan routes:

1. Observe the execution host's planning and permission capabilities independently through the AC-ADR-036 Guide. Respect active/explicitly requested Plan. Recommend Plan for substantial ambiguous work, but continue permitted read-only discovery and conversation when controls are inactive, missing, declined, or unknown. Do not invent host controls or treat unknown state as write permission.
2. Inspect discoverable facts, reuse prior answers, and resolve only open material decisions. Derive persistence intent and paths from the task and repository; bundle unresolved destination, directory, overwrite, and governance actions at the final checkpoint.
3. Prepare the complete reviewable draft, including exact scope, protected state, proof obligations, receipts, rollback, and separate approval boundaries. Ask positively to approve that version and its named save actions. Reuse a prior approval of the same version/scope; a native final approval can serve this checkpoint when its actual semantics confirm both. A mode toggle alone is not content approval.
4. Keep the approval while awaiting any required Plan exit or permission. Exit active Plan before mutation. If state is unknown, continue no-write work only until it is resolved. Do not repeat the unchanged approval after exit.
5. Recheck repository, target paths, authority, and protected state before persistence. If content, write scope, destination, or target state changed materially, resolve only the affected change. A specific instruction to change A and save authorizes that bounded revision without an extra ceremony; new ambiguity still asks.
6. For `plan-refactor`, persist only the approved specification and required ADR/index artifacts when authorized, validate and report actual paths, emit a bounded handoff, then stop before implementation. Keep Proposed ADR persistence separate from acceptance. Explicit chat-only delivery completes that delivery and reports persistence as not requested.
7. For `plan-run-refactor`, persist and validate the same required governance slice, then recheck HEAD, index, working tree, authority, dependencies, and external state. Stop dependent execution on material drift; otherwise execute only the unchanged approved plan. An outer task may resume separately authorized implementation after a planning-only handoff.
8. Use structured or asynchronous questions only when exposed. While a required answer is pending, continue only independent authorized work. Silence, timeout, and preselected answers are not approval.

Record approval identity/scope and actual persistence separately. Do not claim a save, ADR acceptance, or implementation from an approved draft alone.

## Risk-based validation receipt

Use the locally adopted AC-ADR-049 mapping to record:

```text
Risk: low | moderate | high | critical
Cadence: reuse | final-batch | checkpointed | reproduce-first
Proof obligations and one owner each:
Reused receipts and reconciliation:
Invalidated receipts and targeted reruns:
Final aggregate gate:
Environment path: none | representative Preview | eligible production fallback
Separate external authorization: <evidence | absent>
```

Do not call local, focused, or Preview evidence production proof. Deployment, publication, production, traffic, destructive migration, and other external actions retain their own approvals.

## Validation

Select focused checks from the changed governance contract and owning boundary. Run an aggregate only when a mandatory gate or distinct proof obligation requires it; content freeze alone is not a reason to execute `npm run validate`. Target repositories use their own confirmed commands and repository-native receipt location. If the user explicitly excludes validation, do not run it; record any mandatory gate as unmet and keep completion blocked.

## Decision lineage

- `adapts`: [ADR-0038](https://github.com/stark-ai-de/agent-skills/blob/main/docs/adrs/0038-expose-finite-skill-workflows-and-permit-intent-bound-agent-selection.long.md).

## Source

- [Agent Skills specification](https://agentskills.io/specification), verified 2026-09-21.

## Revisit

Create a reciprocal successor if the public workflow set, setup coverage model, intent-routing authority, direct-refactor boundary, or Plan lifecycle changes materially. Host-version mechanics and examples may be updated in this Guide when they do not change the canonical decision.

## Selective reference routing

Start with [the ADR catalog](adr-catalog.md). Select entries by `Scope`, `Category`, `Tags`, and `Applies when`:

- Read Short first.
- Read Long when a selected decision governs the task, a conflict exists, or implementation depends on its invariants.
- Read Guide only for current procedures, examples, commands, or compatibility notes.
- Do not load the entire library for a narrow task.
- Treat Long as canonical. Short cannot relax it; Guide is non-normative.

Route skill behavior through:

- **Workflows:** [AC-ADR-071 Short](ac-adr-071-run-repository-bootstrap-during-setup.short.md) · [Guide](ac-adr-071-run-repository-bootstrap-during-setup.guide.md).
- **Validation:** [AC-ADR-049 Guide](ac-adr-049-distinguish-change-risk-from-representative-environment-observation.guide.md).
- **Host state:** [AC-ADR-036 Guide](ac-adr-036-keep-architecture-compass-portable-through-host-adapters.guide.md).
- **Worktrees and harness alignment:** [AC-ADR-054 Short](ac-adr-054-isolate-agent-writes-in-external-git-worktrees.short.md) · [Long](ac-adr-054-isolate-agent-writes-in-external-git-worktrees.long.md) · [Guide](ac-adr-054-isolate-agent-writes-in-external-git-worktrees.guide.md). Load for relevant Setup adoption or work governed by its local mapping; compare the assigned workspace with effective harness settings before writing, preserving existing consumer ADR authority.
- **Execution and claims:** [AC-ADR-003 Guide](ac-adr-003-coordinate-agents-and-execute-only-approved-bounded-slices.guide.md) · [AC-ADR-004 Guide](ac-adr-004-report-staged-evidence-and-protect-public-outputs.guide.md).
- **Presentation:** [AC-ADR-050 Short](ac-adr-050-use-semantic-status-markers-in-user-facing-receipts.short.md) · [Guide](ac-adr-050-use-semantic-status-markers-in-user-facing-receipts.guide.md).
- **Adopted Jev host advice:** [AC-ADR-065 Short](ac-adr-065-require-qualified-jev-host-advice-after-repository-adoption.short.md) · [Long](ac-adr-065-require-qualified-jev-host-advice-after-repository-adoption.long.md) · [Guide](ac-adr-065-require-qualified-jev-host-advice-after-repository-adoption.guide.md); load for local adoption, host prerequisite evidence, or compliance audit.
- **Product planning:** [AC-ADR-067 Short](ac-adr-067-coordinate-product-planning-through-intent-bound-skill-contracts.short.md) · [Long](ac-adr-067-coordinate-product-planning-through-intent-bound-skill-contracts.long.md) · [Guide](ac-adr-067-coordinate-product-planning-through-intent-bound-skill-contracts.guide.md); load for coordinated feature planning, module-contract refinement or relevant Setup adoption. Use [AC-ADR-068 Long](ac-adr-068-reuse-explicit-skill-preselection-with-separate-provisioning-grants.long.md) for selected-skill reuse and separately authorized provisioning.
- **Conflicts:** [AC-ADR-046 Guide](ac-adr-046-rank-architecture-evidence-without-expanding-operational-authority.guide.md).

For provider mechanics, resolve the applicable public AC-ADR and load its Long first. Then conditionally read [the internal ADR index](internal/internal-adr-index.md) and only `AC-INTERNAL-001` for persistence resolution or `AC-INTERNAL-002` for receipt rendering. Internal ADRs are implementation policy, do not enter target-repository adoption, and cannot relax an accepted public Long decision.

Use the catalog for namespace authority, lineage, canonical Long variants, and task-specific decisions. AC-ADR-001 is superseded historical context only.

For an explicitly requested preferred web stack, start with AC-ADR-080 and its Guide; emit the actual candidate components and their applicability in setup or plan output. Use AC-ADR-075 for public skill repositories. Preserve local ADRs and check compatibility before selecting.

For web decisions, select each concern independently. Start with the relevant Short and consult Long before applying the decision. Include the retained option, candidate, missing evidence and next decision in setup or plan output.

- [AC-ADR-081](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.short.md) for static pages, islands, embedded Preact clients and connected Solid applications.
- [AC-ADR-082](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.short.md) for workers, WASM SIMD, vgpu, TypeGPU or next-use-gpu.
- [AC-ADR-083](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.short.md) for Blood and Vessel experiments.
- [AC-ADR-084](ac-adr-084-derive-approved-interfaces-from-one-service-contract.short.md) for shared API, SDK, CLI and MCP contracts.

These are conditional candidates outside the seven-decision foundation. A web profile alone does not select a GPU implementation, native runtime, second renderer or agent tool.

For CI optimization, select AC-ADR-076 for workflow critical paths and runner capacity, AC-ADR-077 for trusted reusable build work, AC-ADR-078 for fixture-only overhead, and AC-ADR-079 for verified tool bootstrap and compiler tuning. Pair with applicable AC-ADR-025/049/060–062; no new foundation decisions or unconditional tooling migration.

For testing work, use the catalog to select AC-ADR-059 for repository validation ownership, AC-ADR-060 for runtime/state effects, AC-ADR-061 for distributed proof, and AC-ADR-062 for transform-cache evaluation. Select only applicable candidates; keep the seven-decision evidence-empty foundation unchanged. Map existing equivalent local decisions instead of duplicating them. Audit adopted outcomes without writes and distinguish `met`, `unmet`, `unmeasured`, `waived`, and `not-applicable` from execution statuses. Use the [testing receipt](../assets/testing-outcome-receipt-template.md) within the target's existing evidence convention. Before promoting testing changes, derive public ADR, triplet and adoptable counts from the current catalog; reconcile the complete adoption matrix, decision locks/lineage and eval inventory, then verify regenerated/clean-installed skill byte identity and exclusion of fixture/eval files from installed payloads. Apply the AC-ADR-049 `high` risk floor when promotion changes a public governance or distribution contract, including changes expressed in documentation.
