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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reuse input-bound build work within its trust and runtime boundary while re-executing the required proof.

Variants: **Short** · [Long, canonical](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.long.md) · [Guide](ac-adr-077-reuse-trusted-build-inputs-and-intermediates-not-proof.guide.md)

## Context

Dependency and compiler work can dominate repeated builds. A cache or transferred artifact can save that work, but stale or untrusted contents can invalidate both correctness and release provenance.

## Decision summary

Reuse immutable dependencies, staged inputs and compiler intermediates only under explicit input identity, validation, trust and eviction rules. Always execute required build/incremental invalidation and tests for the current subject. Reuse an exact build artifact only for a compatible consumer with verified provenance; never treat a cache hit as a test or release pass. Qualify cold, warm, changed-input and missing/corrupt cases and measure transfer cost.

## Consequences

Correct build reuse can cut compiler and download time. More provenance and invalidation checks are needed; a cache can cost more than a rebuild.
