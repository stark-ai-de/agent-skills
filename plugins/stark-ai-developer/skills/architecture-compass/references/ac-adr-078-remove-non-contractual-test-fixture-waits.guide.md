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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Eliminate fixture-only idle time and redundant setup without relaxing the behavioral or cleanup contract.

Variants: [Short](ac-adr-078-remove-non-contractual-test-fixture-waits.short.md) · [Long, canonical](ac-adr-078-remove-non-contractual-test-fixture-waits.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

Trace setup and teardown with monotonic timings, then demonstrate the idle delay using a focused fixture. For a child process, race its actual exit against a deadline, clear the timer in a finally path, and retain the forced shutdown fallback. For a Python test HTTP server, compare the default shutdown polling interval with a shorter fixture-only interval and still call shutdown, join and close. For compiled fixtures, cache immutable code per input identity but instantiate each runtime with unique configuration and resource ownership.

Run the original and changed suites on the same runtime and workload, compare case identities, outcomes and skips, and exercise injected failure and cancellation. Measure both teardown savings and CPU/memory counter-metrics. Revert to proven behavior if parallel time or isolation regresses.

## Official sources

- [Python socketserver lifecycle](https://docs.python.org/3/library/socketserver.html#socketserver.BaseServer.serve_forever)
- [Node.js timers](https://nodejs.org/api/timers.html)
- [Node.js test runner](https://nodejs.org/api/test.html)
