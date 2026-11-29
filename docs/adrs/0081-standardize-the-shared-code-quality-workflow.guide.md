# ADR-0081: Standardize the shared code-quality workflow

ID: ADR-0081
Title: Standardize the shared code-quality workflow
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: repository
Category: stack-tooling
Tags: code-quality, oxc, knip, baseline, ci
Applies when: Changing the shared provider, repository quality commands, checks or migration wiring.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: ADR-0080
Superseded by: None
Guide verified: 2026-11-28
Gist: Use the package commands and adoption skill with a qualified lockfile and preserved repository-specific checks and baseline.

Variants: [Short](0081-standardize-the-shared-code-quality-workflow.short.md) · [Long, canonical](0081-standardize-the-shared-code-quality-workflow.long.md) · **Guide**

## How to apply

This guide is non-normative. The [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality) owns adoption and repair instructions. Apply the reviewed released [package contract](https://github.com/servrox/code-quality#readme) and use the [local quality runbook](../../tools/quality/README.md) for maintained boundaries, extensions and baseline operations. Keep the historical evidence of the existing lint baseline under ADR-0080.

## Verification

Run a frozen install, `pnpm run quality:doctor` and `pnpm run validate:quality`. The native correctness gate and the hosted required Validate job must also pass. Record the locked npm release, actual maintained coverage and the status of each required tool.

## Revisit

Requalify a lockfile update, source-scope change, additional rule, or change to the migration allowance. Resolve compatibility blockers within their owned scope and keep the required gate active.
