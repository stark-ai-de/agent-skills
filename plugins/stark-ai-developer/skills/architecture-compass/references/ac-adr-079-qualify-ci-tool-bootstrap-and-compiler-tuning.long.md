# AC-ADR-079: Qualify CI tool bootstrap and compiler tuning

ID: AC-ADR-079
Title: Qualify CI tool bootstrap and compiler tuning
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: quality-delivery
Tags: ci, toolchain, compiler, bootstrap, supply-chain, performance
Applies when: CI repeatedly compiles a fixed validation tool or underuses the allocated build runner.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reduce tool setup and compiler work with verified binaries and bounded resource-aware settings.

Variants: [Short](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.short.md) · **Long, canonical** · [Guide](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.guide.md)

## Context

Building a fixed validator from source every run or artificially restricting compiler workers can consume the critical path. Faster bootstrap and compiler profiles can also reduce security or diagnostic fidelity if adopted without qualification.

## Decision

A repository SHALL measure tool bootstrap and compiler cost before adjusting the toolchain for CI. Prefer an official compatible prebuilt release of the same required tool version when the repository can independently verify its digest/provenance, supported OS/architecture, and equivalent command behavior. Keep the existing contract adapter, flags and check identity; reject unsupported or unverifiable binaries. Preserve applicable source-build qualification where it is itself a product requirement.

Tune compiler concurrency against actual runner resources, nested test workers and measured peak memory; never assume every subprocess can claim all cores. A test-specific compilation profile may reduce unnecessary debug metadata only when required backtrace/source diagnostics and assertions remain available. Production, signing, packaging and required native configurations retain their own profiles and equivalence requirements. Do not change compiler versions, dependency versions or security checks merely to obtain a timing improvement.

Compare matched cold/warm runs including tool download, verification, installation and setup. Record supported platform coverage, output/diagnostic contracts, resource and cost counter-metrics and rollback. Changes to tool origin, compiler flags, runner policy or required proof re-open the affected qualification.

## Invariants

- Tool versions, verified sources/digests, commands and exit behavior remain attributable and policy compliant.
- Compiler parallelism is bounded; memory exhaustion or flaky outcomes are not hidden by retries.
- Test-only profile changes do not modify release binaries or remove required diagnostics.
- The same mandatory check still fails when a relevant negative fixture fails.

## Failure handling

Preserve the previous equivalent validation route or disable the affected optimization if evidence is missing, correctness changes or an owned resource budget is breached. Record exact scope, owner, evidence and revisit trigger; no waiver may turn failed or absent required proof into success.

## Consequences

A smaller setup/compile cost can improve the critical path without adding runners. Pinned binary trust, diagnostic compatibility and memory qualification add explicit responsibilities.
