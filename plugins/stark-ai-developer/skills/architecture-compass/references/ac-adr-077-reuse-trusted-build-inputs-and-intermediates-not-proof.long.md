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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reuse input-bound build work within its trust and runtime boundary while re-executing the required proof.

Variants: [Short](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.short.md) · **Long, canonical** · [Guide](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.guide.md)

## Context

Dependency and compiler work can dominate repeated builds. A cache or transferred artifact can save that work, but stale or untrusted contents can invalidate both correctness and release provenance.

## Decision

CI MAY reuse disposable dependency caches, compiler intermediates and immutable artifacts when their ownership, identity, invalidation, provenance and consumer contract are explicit. Distinguish package-manager download caches, incremental build state, transformed modules (AC-ADR-062), complete build artifacts and validation receipts; these have different guarantees.

Define cache namespaces from relevant platform, architecture, toolchain/compiler, flags, target, manifests, lockfiles, scripts and environment inputs. Source-sensitive outputs must be invalidated by complete source identity or the build system's verified incremental dependency graph. Test that changed inputs rebuild the required output. A cache key alone is not proof of correct internal invalidation. Retain pinned tool verification and normal frozen dependency resolution.

Restrict creation or promotion of caches to appropriate trusted subjects and prevent untrusted PR state from influencing privileged publication. Never cache secrets, mutable user state, credentials or validation outcomes as correctness substitutes. Share staged inputs read-only where concurrent consumers need the same bytes. Complete artifact fan-out SHALL bind the producer, source, build mode/configuration, toolchain, digest and run/attempt; verify the binding before consumption or rebuild. Never share incompatible platform or deployment-mode outputs.

Use supported cache restore/save and eviction semantics. A miss or invalid entry must take a bounded clean build path, preserving the original tests and quality gates. Release artifact identity and attestations remain under existing release decisions; do not silently substitute recompilation for byte-preserved promotion.

## Invariants

- Cold, warm and cache-disabled validation have equivalent required inventories and outcomes; changed inputs and corrupt/missing state produce correct fresh behavior.
- Cache writers and readers respect the trust boundary; concurrent consumers cannot alter each other's immutable inputs.
- A cached artifact is not a fresh correctness receipt or release authorization.
- Benchmark download, transfer, extraction, save, storage and invalidation as well as local compilation time.

## Failure handling

Preserve the previous equivalent validation route or disable the affected optimization if evidence is missing, correctness changes or an owned resource budget is breached. Record exact scope, owner, evidence and revisit trigger; no waiver may turn failed or absent required proof into success.

## Consequences

Correct build reuse can cut compiler and download time. More provenance and invalidation checks are needed; a cache can cost more than a rebuild.
