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
Variant: Short
Canonical variant: Long
Supersedes: AC-ADR-070
Superseded by: none
Guide verified: 2026-11-28
Gist: Keep independent public-skill stack choices and use the shared commands and adoption skill for applicable source.

Variants: **Short** · [Long, canonical](ac-adr-075-adopt-shared-quality-in-the-public-skill-repository-profile.long.md) · [Guide](ac-adr-075-adopt-shared-quality-in-the-public-skill-repository-profile.guide.md)

## Context

A selectable stack profile records the independent tooling and delivery decisions for a new public skill repository.

## Decision summary

Retain the `public-skill-repository` profile with its independent component choices. Use [AC-ADR-074](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.short.md), the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) and [`@servrox/code-quality`](https://github.com/servrox/code-quality#readme) for maintained JavaScript and TypeScript. Qualify the installed release, tools, coverage and CI. Confirm the disposition of each profile component against target evidence and authority.

## Consequences

The profile shares one quality setup with other consumers. Application frameworks and operational capabilities are selected from repository needs.
