# AC-ADR-074: Run shared quality through the package and adoption skill

ID: AC-ADR-074
Title: Run shared quality through the package and adoption skill
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: code-quality, oxc, knip, ci, compatibility
Applies when: Establishing, auditing, or changing quality enforcement for maintained JavaScript or TypeScript.
Adoptable: true
Variant: Short
Canonical variant: Long
Supersedes: AC-ADR-069
Superseded by: none
Guide verified: 2026-11-28
Gist: Use the adoption skill and shared executable quality policy with reproducible installations and repository-owned boundaries.

Variants: **Short** · [Long, canonical](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.long.md) · [Guide](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.guide.md)

## Context

Shared presets left consumers to rebuild the same commands and allowed optional checks to disappear during adoption.

## Decision summary

Use the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) to adopt, repair and update [`@servrox/code-quality`](https://github.com/servrox/code-quality#readme) on applicable maintained JavaScript and TypeScript. The package supplies the standard script behavior for lint, format, dead code, duplication and architecture. Keep `latest` in the consumer manifest and qualify the concrete lockfile release at setup, repair or update. Preserve the local package manager, compiler, existing correctness, repository-specific scope and explicit ownership of baseline and compatibility decisions. Require the full configured gate in CI.

## Consequences

Local and hosted runs use the same commands and checked release. The setup receipt shows incomplete coverage, remaining migration debt and its owner.
