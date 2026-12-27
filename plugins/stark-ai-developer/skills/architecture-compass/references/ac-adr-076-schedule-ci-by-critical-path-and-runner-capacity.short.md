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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Optimize time to the complete required verdict using measured queue, execution and billed runner costs.

Variants: **Short** · [Long, canonical](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.long.md) · [Guide](ac-adr-076-schedule-ci-by-critical-path-and-runner-capacity.guide.md)

## Context

Serial validation often hides independent work, while excessive fan-out repeats setup and can delay scarce runners. The job graph, rather than a single fast step, determines feedback latency.

## Decision summary

Model the required validation as a dependency graph. Parallelize independent costly lanes; share setup within compatible lanes and consolidate scarce-runner allocations when queue evidence supports doing so. Keep every mandatory predecessor in the existing fail-closed verdict. Benchmark wall time including queues separately from runner allocation and cost; re-evaluate the next bottleneck after each change. Cancel only obsolete work with an explicitly safe scope.

## Consequences

Better feedback can require more runner minutes; queue-aware topology and a fail-closed gate keep the tradeoff visible.
