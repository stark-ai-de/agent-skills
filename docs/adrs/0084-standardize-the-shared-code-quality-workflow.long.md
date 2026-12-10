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
Variant: Long
Canonical variant: Long
Supersedes: ADR-0080
Superseded by: None
Guide verified: 2026-11-28
Gist: Use the package commands and adoption skill with a qualified lockfile and preserved repository-specific checks and baseline.

Variants: [Short](0084-standardize-the-shared-code-quality-workflow.short.md) · **Long, canonical** · [Guide](0084-standardize-the-shared-code-quality-workflow.guide.md)

## Decision

Use the [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) and [`@servrox/code-quality`](https://github.com/servrox/code-quality#readme) under the shared command contract in AC-ADR-074. Set the root dependency selector to `latest` and qualify the concrete stable release and compatible tools during setup, repair or update. Commit pnpm's resolved integrity-bearing lockfile and use frozen installs for normal development and CI. Retain the repository supply-chain controls.

Require the package's standard lint, format, dead-code, duplication and dependency checks in the root `quality:check` command and existing Validate job. Preserve the repository's separate native correctness and existing compiler, framework and behavior checks. Keep maintained paths, deliberate entrypoints, approved exceptions, repository extensions and baseline data local. Retain the reviewed lint allowance and its independent pull request base comparison. Additional allowances or exceptions need owner approval and measured evidence. Missing or failed checks and baseline increases remain blocking.

## Why

- Consumers use the same documented commands and need one source for their implementation.
- Existing correctness and migration limits are independently required.

## Options

- Use the provider runner and keep repo-specific scope and checks in its configuration.
- Reimplement package commands in local wrappers. This duplicates execution and policy across consumers.

## Consequences

The repo adopts newly released package behavior through reviewed lockfile updates. Local configuration and reviewed migration data remain part of the required gate.
