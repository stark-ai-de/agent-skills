# AC-ADR-077: Reuse trusted build inputs and intermediates, not proof

ID: AC-ADR-077
Title: Reuse trusted build inputs and intermediates, not proof
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: quality-delivery
Tags: ci, build-cache, artifacts, provenance, invalidation
Applies when: CI repeatedly downloads, compiles, or stages identical validated build inputs or intermediates.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reuse input-bound build work within its trust and runtime boundary while re-executing the required proof.

Variants: [Short](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.short.md) · [Long, canonical](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

For Cargo, an example is a platform/target/toolchain-specific registry and build-directory cache. Keep the locked build invocation and all tests; save from a trusted main run after success, use a cold fallback and prove changed source/flags/toolchain invalidation. The compilation cache may not need every source hash in its outer key if Cargo's incremental graph is qualified. Never cache signing credentials.

For multi-job build-to-browser proof, stage once only if producer and consumer require the same build mode, target, source SHA and configuration. Transfer a digest-bound artifact and verify the receipt; otherwise build separately. For offline containers, stage identical tracked source and dependency data once, mount read-only in each shard, and isolate all mutable outputs.

Record cold/warm distributions, restoration and upload/storage costs, cache trust policy, invalidation scenarios and exact artifact identity. Avoid a universal cache backend or a claimed benefit based only on hits.

## Official sources

- [Cargo build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html)
- [GitHub Actions cache dependencies](https://docs.github.com/en/actions/using-workflows/caching-dependencies-to-speed-up-workflows)
- [GitHub Actions artifacts](https://docs.github.com/en/actions/concepts/workflows-and-actions/workflow-artifacts)
