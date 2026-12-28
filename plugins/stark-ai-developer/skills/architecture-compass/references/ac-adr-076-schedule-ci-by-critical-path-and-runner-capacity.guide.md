# AC-ADR-076: Schedule CI by critical path and runner capacity

ID: AC-ADR-076
Title: Schedule CI by critical path and runner capacity
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: quality-delivery
Tags: ci, critical-path, scheduling, runner-cost, performance
Applies when: A repository changes CI job dependencies, runner allocation, validation lanes, or cancellation policy.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Optimize time to the complete required verdict using measured queue, execution and billed runner costs.

Variants: [Short](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.short.md) · [Long, canonical](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

1. Export a representative set of job/step timestamps and conclusions. Compare same check set, platform, runner type, cache state and source scope; indicate median/spread and sample count. Exclude no-step runs from execution estimates but report their availability separately.
2. Draw the graph. Example: setup → quality and build in parallel → existing required gate. Within a scarce macOS lane, one allocation can run both supported interpreter versions sequentially with distinct results. Within a wide Linux runner, parallel independent tasks after a single setup can be cheaper than separate jobs.
3. Retain the existing required job ID and evaluate all required dependencies on completion. GitHub Actions exposes only direct dependencies in `needs`. List each required job directly or consume an intermediate gate that checks the full expected set and propagates failures. With `if: always()`, require an explicit success for every mandatory result. Test missing, skipped, cancelled and failed jobs under AC-ADR-061, including a failed test followed by successful cleanup.
4. Calculate monthly wall wait from per-trigger timing and volume; calculate runner usage as the sum of allocations, including provider rounding, and cost from the verified rate and plan/credits. Report time saved versus additional compute separately. Rebenchmark the next critical lane and use measured queue tails before switching provider or sizing.
5. Protect release/main jobs from PR-only obsolete-work cancellation and retain diagnostics. Use an opt-in change, exact-head CI evidence and rollback to the previous graph.

## Official sources

- [GitHub Actions direct job dependencies](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#needs-context)

- [GitHub Actions workflow syntax](https://docs.github.com/en/actions/writing-workflows/workflow-syntax-for-github-actions)
- [GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
- [GitHub Actions billing](https://docs.github.com/en/billing/managing-billing-for-your-products/managing-billing-for-github-actions/about-billing-for-github-actions)
