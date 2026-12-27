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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Measure the complete operation and keep a correct path for unsupported or lost devices.

Variants: **Short** · [Long, canonical](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.long.md) · [Guide](ac-adr-082-gate-browser-acceleration-on-measured-benefit-and-safe-fallback.guide.md)

## Decision summary

Keep a correct CPU or accessible rendering fallback. Evaluate workers, WASM SIMD and WebGPU per workload with cold and warm end-to-end measurements. Promote only verified improvements with parity and device-loss recovery. Treat unverified compiler integrations as experiments.

## Consequences

Users retain the core interaction on limited devices. Maintaining multiple execution paths costs test time and is justified only by measurable user benefit.
