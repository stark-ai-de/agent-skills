# AC-ADR-082: Gate browser acceleration on measured benefit and safe fallback

ID: AC-ADR-082
Title: Gate browser acceleration on measured benefit and safe fallback
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: target-repository
Category: frontend
Tags: webgpu, wasm, simd, workers, compute, rendering
Applies when: Considering browser acceleration for numerical work or interactive visualization.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Measure the complete operation and keep a correct path for unsupported or lost devices.

Variants: [Short](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.short.md) · **Long, canonical** · [Guide](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.guide.md)

## Context

Moving work off the UI thread can improve responsiveness without improving throughput. A fast GPU kernel can lose its advantage to compilation, buffer copies or readback. Device access may also disappear mid-request.

## Decision

First identify a budget miss under AC-ADR-025. Keep ordinary forms, navigation and DOM updates in the UI framework. Leave access control and authoritative queries in the trusted service. Avoid downloading protected or excessive data to justify client computation.

1. Define a framework-independent operation with input and output types, resource limits, cancellation and an owner. Establish a JavaScript reference for numerical results with explicit precision, ordering and tolerance rules. For graphics, preserve an accessible equivalent for essential information and actions.
2. Choose execution placement separately from the compute engine. Compare a worker for main-thread contention, WASM SIMD for CPU-bound numeric work and WebGPU for parallel workloads or rendering. Load optional code on demand. Share an implementation across UI frameworks only when actual consumers need it.
3. On representative devices, compare the same inputs and visible result against the baseline. Include cold initialization, compilation, worker messaging, upload, execution, readback, presentation, memory and warm reuse where relevant. Set workload thresholds from repeatable results. A kernel timer or the mere presence of an API cannot select the backend.
4. Check required features and limits at runtime. Handle missing adapters, rejected initialization, insufficient resources, device loss and worker failure. Bound retries, release resources, discard stale results and preserve or reconstruct input for a safe fallback. Never replay a cancelled job or duplicate a side effect.
5. Verify parity on representative and boundary inputs, cancellation, failure during execution and forced fallback. Enable acceleration only for qualified combinations that improve the target budget without breaking other requirements. Keep a disable path. Unsupported combinations use the verified baseline.

An experimental compiler or framework adapter requires its own build and runtime evidence. Keep it outside the default build until generated output, unsupported operations and fallback behavior have been verified on the target.

## Consequences

Users retain the core interaction on limited devices. Maintaining multiple execution paths costs test time and is justified only by measurable user benefit.
