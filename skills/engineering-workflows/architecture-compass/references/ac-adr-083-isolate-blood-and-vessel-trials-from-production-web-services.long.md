# AC-ADR-083: Isolate Blood and Vessel trials from production web services

ID: AC-ADR-083
Title: Isolate Blood and Vessel trials from production web services
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: target-repository
Category: runtime-platform
Tags: blood, vessel, native, benchmarks, rollback
Applies when: Evaluating Blood frameworks or native HTTP paths for an existing web workload.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Compare equivalent work in isolation and require a separate production decision.

Variants: [Short](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.short.md) · **Long, canonical** · [Guide](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.guide.md)

## Context

Native HTTP handling, application code, rendering and browser interactivity can run in different runtimes. A faster response from an in-memory lookup or prerendered page gives little evidence about an authenticated, database-backed application.

## Decision

Retain the accepted local service as the control. For a requested AC-ADR-080 profile, use its qualified Bun/Elysia service and Solid client where applicable. Name the bottleneck, the expected benefit and a stop condition before running a trial.

- Limit the trial to a disposable environment, synthetic data and one replaceable boundary. Exclude production traffic, credentials, tenant data and security-sensitive duties. Keep unaudited cryptography and TLS out of trusted paths. Record upstream warnings, versions, supported platforms and ownership.
- For a server comparison, hold the client and API contract fixed. Record which process handles HTTP, application logic and rendering. Compare static with static and live with live. Treat a simultaneous renderer and server change as a whole-stack comparison with separate attribution.
- Use matching hardware, concurrency, cache state, payloads, database work, validation and response semantics. Verify correct results and errors first. Report latency distributions, throughput, memory, CPU and failure rates. Measure browser transfer, hydration and interaction separately when the delivered UI changes. Label upstream results and unmeasured stages explicitly.
- Require a qualified toolchain and reproducible artifact, supported runtime and dependency lifecycle, reviewed security boundaries, failure isolation, operational visibility and a tested rollback under AC-ADR-014, AC-ADR-019, AC-ADR-022 and AC-ADR-023. An upstream production warning, unmet requirement or missing parity blocks promotion.

End the trial by removing the experimental path or recording its owner, remaining gaps and revisit trigger. Production use requires a separate accepted local decision with demonstrated benefit against AC-ADR-025 and explicit rollout authority. A successful experiment grants neither.

## Consequences

Teams can test native runtimes without tying UI choice or production reliability to a prototype. Controlled comparisons may cost more than an upstream benchmark and can justify keeping the existing service.
