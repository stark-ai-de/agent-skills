# ADR-0083: Bundle reviewed Focus profile dependencies

ID: ADR-0083
Title: Bundle reviewed Focus profile dependencies
Status: Proposed
Date: 2026-12-02
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: focus, plugins, skills, reader, mcp, ownership, distribution
Applies when: Bundling or updating third-party Focus profile references.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-02
Gist: Focus owns routing and bundles only pinned, reviewed profile references and notices.

Variants: **Short** · [Long, canonical](0083-bundle-reviewed-focus-profile-dependencies.long.md) · [Guide](0083-bundle-reviewed-focus-profile-dependencies.guide.md)

## Decision

Focus may distribute reviewed, licensed instruction extracts from I Have ADHD, Caveman, Ultracave, Megacave and Ponytail as generated internal references of its own router. Pin each source revision and file digest, preserve applicable licenses and notices, and review each adaptation. Focus alone owns activation, audience routing and state. The exception covers these five dependencies only and takes effect upon acceptance.

## Context

Hosted and local users need the same reviewed instructions.

## Consequences

Distribution requires reproducible references, source attribution and a reviewed adaptation diff. Existing catalog admission rules apply elsewhere.
