# AC-ADR-078: Remove non-contractual test fixture waits

ID: AC-ADR-078
Title: Remove non-contractual test fixture waits
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: quality-delivery
Tags: testing, fixture-lifecycle, teardown, performance, isolation
Applies when: Test setup, fixture compilation, polling, timers or cleanup dominate execution without proving product behavior.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Eliminate fixture-only idle time and redundant setup without relaxing the behavioral or cleanup contract.

Variants: [Short](ac-adr-078-remove-non-contractual-test-fixture-waits.short.md) · **Long, canonical** · [Guide](ac-adr-078-remove-non-contractual-test-fixture-waits.guide.md)

## Context

A test may spend most of its time compiling identical fixture code, waiting for a polling tick, or retaining a deadline after work has already completed. Removing that delay is different from shortening a product timeout or dropping a real integration path.

## Decision

Test fixtures SHALL own their lifecycle and distinguish contract-required timing from avoidable harness overhead. Profile repeated setup, transformation, readiness, shutdown, polling and timeout paths. Prefer bounded observation of actual readiness or completion to unconditional sleep; clear pending timers once their guarded operation finishes. Keep the original deadline and escalation/failure behavior when the deadline itself protects a contract.

Reuse immutable fixture preparation, including compiled entrypoints, only with qualified input identity and a freshly evaluated per-case module/configuration, fresh mutable resources, and appropriate cleanup. Do not reuse stateful singleton instances, mocked outcomes, database state or stale assertions merely to save setup. AC-ADR-060 and AC-ADR-062 continue to govern effects and transform identity.

A test-only loopback server may use a shorter supported shutdown polling interval if the real protocol requests, timeout behavior, shutdown/join/close and error assertions remain equivalent. Do not apply fixture timing constants to production services by inference. Preserve tests of timeouts, retries, restarts, cancellation and lost acknowledgments; never make time-dependent tests pass by weakening the observable requirement.

## Invariants

- The same expected cases still run; outputs and assertions remain equivalent for success, failure and cancellation.
- Fixture isolation and teardown are evaluated under repeated and parallel runs, including absence of dangling timers/processes or fixture state.
- Product timeout and escalation semantics are unchanged unless separately approved.
- A local test timing improvement is not attributed to the whole hosted workflow without measurement.

## Failure handling

Preserve the previous equivalent validation route or disable the affected optimization if evidence is missing, correctness changes or an owned resource budget is breached. Record exact scope, owner, evidence and revisit trigger; no waiver may turn failed or absent required proof into success.

## Consequences

Feedback becomes faster without changing product behavior. Tests need precise lifecycle ownership instead of accidental timing assumptions.
