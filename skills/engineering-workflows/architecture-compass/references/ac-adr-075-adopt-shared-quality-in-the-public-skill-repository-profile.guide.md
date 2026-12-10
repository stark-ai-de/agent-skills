# AC-ADR-075: Adopt shared quality in the public skill repository profile

ID: AC-ADR-075
Title: Adopt shared quality in the public skill repository profile
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: stack-profile, code-quality, typescript, pnpm, oxc
Applies when: Setting up a new public skill repository whose maintainer wants a concrete maintained starting stack.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: AC-ADR-070
Superseded by: none
Guide verified: 2026-11-28
Gist: Keep independent public-skill stack choices and use the shared commands and adoption skill for applicable source.

Variants: [Short](ac-adr-075-adopt-shared-quality-in-the-public-skill-repository-profile.short.md) · [Long, canonical](ac-adr-075-adopt-shared-quality-in-the-public-skill-repository-profile.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

Record one disposition and local ADR mapping per independently selected component. Use AC-ADR-027 through AC-ADR-030 for skill format, catalog, promotion and licensing, AC-ADR-058 for applicable package/runtime ownership, and AC-ADR-014 for any application runtime or host.

Map the shared quality component to [AC-ADR-074](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.long.md). Use the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) and [package documentation](https://github.com/servrox/code-quality#readme) for adoption. Record the locked npm release, coverage, baseline decision and required CI. Keep consumer-owned tooling and prove compatibility using the existing migration and delivery ADRs. A pure non-JS/TS project retains native checks.

## Decision lineage

- `generalizes`: [ADR-0035](https://github.com/stark-ai-de/agent-skills/blob/main/docs/adrs/0035-use-stable-native-typescript-with-a-compatibility-lane.long.md), [ADR-0084](https://github.com/stark-ai-de/agent-skills/blob/main/docs/adrs/0084-standardize-the-shared-code-quality-workflow.long.md).

## Official sources

- [Agent Skills specification](https://agentskills.io/specification)
- [pnpm documentation](https://pnpm.io/)
