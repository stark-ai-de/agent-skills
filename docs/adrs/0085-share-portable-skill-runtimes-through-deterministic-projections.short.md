# ADR-0085: Share portable skill runtimes through deterministic projections

ID: ADR-0085
Title: Share portable skill runtimes through deterministic projections
Status: Proposed
Date: 2026-12-10
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: skills, projections, code-quality
Applies when: Sharing executable helpers across independently installable skills.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-10
Gist: Maintain shared helpers once and derive exact portable copies with drift verification.

Variants: **Short** · [Long, canonical](0085-share-portable-skill-runtimes-through-deterministic-projections.long.md) · [Guide](0085-share-portable-skill-runtimes-through-deterministic-projections.guide.md)

## Decision

Maintain shared runtime helpers once inside an owning canonical skill under `skills/`. Keep host-specific entrypoints and discovery policy in each consuming skill. Derive only the common or context-specific modules a consumer uses, with relative, self-contained runtime imports.

Declare source and destination groups in `scripts/lib/skill-runtime-projections.mjs`. Generate exact byte copies into consumers' `scripts/generated/` trees with deterministic source paths and SHA-256 provenance. Reject links and special files. Check mode reports missing, modified and unexpected generated files without writing; synchronization replaces derived files and removes obsolete generated files.

Synchronize runtimes before portable plugin projection and verify both in the existing projection gate. Preserve supported runtime versions, CLI contracts, backup custody and recovery behavior. Keep the shared quality scope, duplicate threshold and lint baseline unchanged: maintained common implementations remain scanned and tested, and distribution copies use the provider's existing generated-file classification. This decision introduces no exception to ADR-0084 and supersedes no accepted decision.

Require a complete owner inventory for artifact-excluded JavaScript under public skill scripts. Each such path belongs to exactly one declared projection; each canonical JavaScript owner remains inside the configured duplicate-scan roots and outside provider and consumer ignore patterns. Inspect all source and destination trees before writing any consumer. Reject undeclared outputs, ambiguous ownership and unsafe paths. Execute actual independently copied skill and plugin trees in the mandatory validation aggregate, including missing-runtime cases that must not fall back to repository files.

## Context

Shared helper implementations must remain consistent without making separately installed skills depend on sibling directories or repository files. The reviewed comparison retains checked copies: removing about 195 KiB of repeated runtime code from the checkout would require new installation channels and a release-contract migration, while Git already reuses the same canonical code blobs. Long records the measurements and alternatives.

## Consequences

Fixes have one maintained owner while standalone skills retain their own required files. Generated copies stay reviewable, reproducible and protected by ownership, drift and isolated-execution checks. Zero maintained-source duplicate findings does not mean zero physical distribution copies.
