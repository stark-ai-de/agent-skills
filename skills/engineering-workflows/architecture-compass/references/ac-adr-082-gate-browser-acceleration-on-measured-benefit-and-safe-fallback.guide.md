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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Measure the complete operation and keep a correct path for unsupported or lost devices.

Variants: [Short](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.short.md) · [Long, canonical](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The canonical Long decision controls.

### Choose one experiment at a time

- For a graph, let Solid or Preact own controls, focus and selection. Try [vgpu](https://github.com/vercel-labs/vgpu) for WGSL rendering. Keep a searchable list with the same selection actions. Verify cleanup on resize, navigation and device loss.
- For a large local score or filter operation, compare a JavaScript worker and WASM SIMD before adding a GPU kernel. [TypeGPU](https://docs.swmansion.com/TypeGPU/getting-started/) is a candidate for typed shader authoring with Vite. Choose one suitable abstraction per feature.
- [next-use-gpu](https://github.com/anusheel/next-use-gpu) targets a subset of typed-array loops using `"use gpu"` and `"use wasm"` with Next.js tooling. Treat a Vite adapter for Solid or Preact as a prototype. Verify production builds, worker imports, SSR isolation, diagnostics for unsupported loops and reference output before relying on it. WGSL import support alone does not compile those directives.

### Exercise recovery

Run the same fixture with GPU access disabled, with the adapter unavailable and with a device lost after submission. If a worker took ownership of a buffer, restore it from an explicit source before retrying. Change the filter while the first job runs and assert that only the newest result reaches the UI. Include empty input, ties and precision-sensitive values.

Record device, browser, workload size, cold and warm end-to-end latency, responsiveness, peak memory, parity and fallback outcome. Keep an unmeasured fast path disabled. A mock can test recovery logic. Record hardware execution separately.

- [Web Workers and transferable objects](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)
- [WebGPU device loss](https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/lost)
