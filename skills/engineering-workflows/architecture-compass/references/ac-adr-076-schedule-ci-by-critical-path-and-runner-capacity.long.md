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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Optimize time to the complete required verdict using measured queue, execution and billed runner costs.

Variants: [Short](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.short.md) · **Long, canonical** · [Guide](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.guide.md)

## Context

Serial validation often hides independent work, while excessive fan-out repeats setup and can delay scarce runners. The job graph, rather than a single fast step, determines feedback latency.

## Decision

For CI changes, the repository SHALL own an explicit dependency graph of required proof and a measured baseline for time to the required verdict, complete workflow duration, queue time and total runner allocation. Choose the topology and runner capacity from the measured critical path, not from an arbitrary shard count, vendor or CPU target.

Run independent quality, build, native, browser, migration and packaging lanes concurrently only when their inputs, platform obligations and resource boundaries permit. Keep true dependencies, platform-specific qualification and release gates intact. Prefer a single allocation for compatible sequential runtime variants when queue scarcity and duplicated setup outweigh parallel speed; keep each variant's result and run later variants after earlier failures where safe. A mandatory failed setup, failed check, cancellation or unexpected skip cannot yield success.

Preserve required check identities or explicitly migrate protection before adoption, using a complete fail-closed fan-in under AC-ADR-061. Preserve local aggregate equivalence. Concurrency groups may cancel superseded pull-request revisions only within explicitly identified repository/workflow/PR scope, never unrelated commits, protected promotion or non-idempotent work. Account for nested workers, CPU, peak memory, artifact transfer and concurrent queue capacity. Runner/provider changes require compatibility, trust, billing and operational approval; provider selection alone does not grant spending or migration authority.

## Invariants

- The same required proof inventory and native/platform coverage remain independently attributable to the exact candidate and base.
- The critical path includes dispatch, queue, setup, execution, dependencies, aggregation and any required transfer.
- A job-level speedup or a green subjob is not a full workflow or integrated release pass.
- Report actual observed timings, replay estimates, and unmeasured stages separately. Do not sum overlapping savings or equate minutes saved with invoice savings.
- A topology that is slower or more expensive outside approved budgets can revert to an equivalent serial or smaller-fan-out graph.

## Failure handling

Preserve the previous equivalent validation route or disable the affected optimization if evidence is missing, correctness changes or an owned resource budget is breached. Record exact scope, owner, evidence and revisit trigger; no waiver may turn failed or absent required proof into success.

## Consequences

Better feedback can require more runner minutes; queue-aware topology and a fail-closed gate keep the tradeoff visible.
