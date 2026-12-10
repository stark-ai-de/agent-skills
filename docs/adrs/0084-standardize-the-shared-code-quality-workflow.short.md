# ADR-0084: Standardize the shared code-quality workflow

ID: ADR-0084
Title: Standardize the shared code-quality workflow
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: repository
Category: stack-tooling
Tags: code-quality, oxc, knip, baseline, ci
Applies when: Changing the shared provider, repository quality commands, checks or migration wiring.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: ADR-0080
Superseded by: None
Guide verified: 2026-11-28
Gist: Use the package commands and adoption skill with a qualified lockfile and preserved repository-specific checks and baseline.

Variants: **Short** · [Long, canonical](0084-standardize-the-shared-code-quality-workflow.long.md) · [Guide](0084-standardize-the-shared-code-quality-workflow.guide.md)

## Context

This repository uses shared quality presets and a reviewed lint baseline. The package now provides the commands and common tool orchestration.

## Decision

Use the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) and [`@servrox/code-quality`](https://github.com/servrox/code-quality#readme) under the shared command contract in AC-ADR-074. Set the root dependency selector to `latest` and qualify the concrete stable release and compatible tools during setup, repair or update. Commit pnpm's resolved integrity-bearing lockfile and use frozen installs for normal development and CI. Retain the repository supply-chain controls.

Require the package's standard lint, format, dead-code, duplication and dependency checks in the root `quality:check` command and existing Validate job. Preserve the repository's separate native correctness and existing compiler, framework and behavior checks. Keep maintained paths, deliberate entrypoints, approved exceptions, repository extensions and baseline data local. Retain the reviewed lint allowance and its independent pull request base comparison. Additional allowances or exceptions need owner approval and measured evidence. Missing or failed checks and baseline increases remain blocking.

## Consequences

The package owns shared execution. Repository maintainers own compatibility, local extensions and reviewed migration allowances.
