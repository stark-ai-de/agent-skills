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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Eliminate fixture-only idle time and redundant setup without relaxing the behavioral or cleanup contract.

Variants: **Short** · [Long, canonical](ac-adr-078-remove-non-contractual-test-fixture-waits.long.md) · [Guide](ac-adr-078-remove-non-contractual-test-fixture-waits.guide.md)

## Context

A test may spend most of its time compiling identical fixture code, waiting for a polling tick, or retaining a deadline after work has already completed. Removing that delay is different from shortening a product timeout or dropping a real integration path.

## Decision summary

Measure fixture setup, execution and teardown separately. Replace unconditional waits with bounded completion-driven synchronization, clear unused timers, and reuse immutable fixture preparation only while creating fresh per-case runtime state. Change fixture-only polling where supported; keep product timeouts, assertions, real requests, failure paths and deterministic cleanup intact. Prove parity and cancellation/failure behavior.

## Consequences

Feedback becomes faster without changing product behavior. Tests need precise lifecycle ownership instead of accidental timing assumptions.
