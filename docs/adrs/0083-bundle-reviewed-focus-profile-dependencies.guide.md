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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-02
Gist: Focus owns routing and bundles only pinned, reviewed profile references and notices.

Variants: [Short](0083-bundle-reviewed-focus-profile-dependencies.short.md) · [Long, canonical](0083-bundle-reviewed-focus-profile-dependencies.long.md) · **Guide**

This guide is non-normative. [Long](0083-bundle-reviewed-focus-profile-dependencies.long.md) owns the decision.

## How to apply

Verify each pinned source and license, review only the required instruction changes and generate references and notices into the staged router.

## Verification

Compare two clean builds and inspect the archive and standalone distribution. Reject extra entry points and test activation and rollback without touching existing upstream installs.

## Current references

See the [Focus specification](../specs/focus-plugin-spec.md) for the routing and release fixtures.

## Revisit

Review a successor decision before expanding the exception.
