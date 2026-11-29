# AC-ADR-071: Run shared quality through the package and adoption skill

ID: AC-ADR-071
Title: Run shared quality through the package and adoption skill
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: code-quality, oxc, knip, ci, compatibility
Applies when: Establishing, auditing, or changing quality enforcement for maintained JavaScript or TypeScript.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: AC-ADR-069
Superseded by: none
Guide verified: 2026-11-28
Gist: Use the adoption skill and shared executable quality policy with reproducible installations and repository-owned boundaries.

Variants: [Short](ac-adr-071-run-shared-quality-through-the-package-and-adoption-skill.short.md) · **Long, canonical** · [Guide](ac-adr-071-run-shared-quality-through-the-package-and-adoption-skill.guide.md)

## Context

Repositories consume one code-quality provider but have implemented separate scripts, baseline wrappers and tool selection. Some required checks never execute when a local tool is missing or the configured source scope is empty.

## Decision

### Assign one owner per responsibility

The repository records a tooling matrix for:

- package installation, workspace membership, registry policy, lifecycle approval and the lockfile;
- compiler, declaration, editor and runtime responsibilities;
- source boundaries, framework environments, entrypoints and repository-specific architecture;
- CI orchestration, task caching, additional checks and migration decisions.

The package manager already adopted by the repository owns installation and lockfile updates. Switching the package manager, runtime or compiler requires an explicit migration with compatibility and rollback evidence. Keep a bounded TypeScript compatibility lane only for named consumers that require it. Record the owning command and removal condition.

### Require the shared commands and coverage

Use the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) to set up, repair and update the [`@servrox/code-quality` package](https://github.com/servrox/code-quality#readme). Install the available stable release under the `latest` manifest selector. Resolve `latest` during setup, repair and dependency updates. Review provenance, integrity and compatible tools and commit the concrete lockfile. Use the frozen lockfile for ordinary installs and CI. Preserve the applicable registry, trust, release-age and lifecycle controls. Report a blocked release without weakening these controls.

The package supplies the standard check, changed check, report, fix and doctor behavior and matching root package scripts. The blocking full check exercises shared Oxlint core, strict, modularity and Anti-Slop, Oxfmt, Knip, jscpd and Dependency Cruiser. Apply React, Playwright and type-aware checks where the source and supported toolchain require them. Verify maintained JS/TS in mixed repositories and retain native checks for the other languages. Record non-applicability for a repository with no maintained JS/TS.

### Qualify compatibility and migrate existing debt

Before Oxc adoption, preserve compatible native correctness and record coverage of representative source, tests, helpers, generated and vendored exclusions, and unsupported syntax. Qualify actual tool execution and failure propagation. The consumer owns local tool config, roots, entrypoints, environment globals, specific architecture boundaries, approved exceptions and additional checks. Register additional quality checks with the package and keep compiler, behavior and runtime verification in their existing owning gates.

Reuse the recorded repository baseline decision. If none exists, present measured findings and obtain the repository owner's decision to require zero findings or use a reviewed migration baseline. Baselines cover countable existing debt and block additions or increases. The owner reviews creation and pruning. Check, CI, setup and repair do not expand allowances. Invalid or missing reports, empty applicable scope, unclassified failures and failed tools are blocking. An exception identifies the exact check and paths, reason and evidence, owner, compensation and removal or revisit condition.

### Adopt through local governance

Map the decision to repository-native governance. Reconcile any applicable accepted conflict before replacing covered behavior. During authorized applicable Compass setup, delegate implementation to the available Code Quality skill. If an individual installation lacks the skill, install it project-locally when the implementation scope and host controls allow. Install and configure the package, wire the mandatory CI command and verify observed coverage. A governance-only request records the implementation obligation and owner. Audit inspects without mutating. Existing authorization for the covered implementation remains reusable.

## Consequences

Consumers call the same implementation while retaining their own scope and package manager. Reproducible checks use the release committed in the lockfile. An approved migration baseline makes regression enforcement possible before legacy cleanup is complete.

## Validation

Verify a clean frozen install, the doctor and full check locally, and blocking hosted CI for the same candidate. Exercise representative failing input and fail-closed behavior. Record actual coverage, local and hosted results, and any remaining blocker with its owner.
