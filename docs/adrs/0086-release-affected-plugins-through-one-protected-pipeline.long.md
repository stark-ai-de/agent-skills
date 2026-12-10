# ADR-0086: Release affected plugins through one protected pipeline

ID: ADR-0086
Title: Release affected plugins through one protected pipeline
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: quality-delivery
Tags: release, plugins, artifacts, matrix
Applies when: Selecting or publishing plugin artifacts in the catalog release.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: ADR-0076, ADR-0077
Superseded by: None
Guide verified: 2026-12-09
Gist: Build affected plugin groups in one protected release pipeline.

Variants: [Short](0086-release-affected-plugins-through-one-protected-pipeline.short.md) · **Long, canonical** · [Guide](0086-release-affected-plugins-through-one-protected-pipeline.guide.md)

## Decision

Release Please remains the sole producer of root release metadata. The protected catalog pipeline uses the exact successful hosted Validate artifacts for the release revision. A single release selection step determines the eligible changed plugin groups and feeds a matrix in Validate. Stark AI Developer and Developer Tools remain a required pair in every stable catalog release, with independent listing identities, versions, transport, archive names and handoffs. Portable remains a required catalog subject. Focus and Ads are independently selectable additions when eligible and their packaged inputs change. The release subject records the exact selected membership, identities, source revision and archive digests. Publish verifies and attests the selected ZIPs, preserves their bytes and existing protected publication and recovery controls, and dispatches post-release evidence. Portal handoffs remain manual and archive-specific. Published tags and their existing asset and verification contracts remain immutable. The existing JSON-only repair exception retains its current scope.

## Why

The fixed Developer pair already has verified packaging and publication controls. Focus and Ads can use those controls without requiring separate release workflows or publishing a fresh artifact when their distributable content has not changed.

## Options

- Chosen: Extend the existing pipeline with an explicit optional product matrix.
- Rejected: Replace the protected pipeline, drop a member of the Developer pair, or rewrite previous releases.

## Consequences

- The release subject and recovery must know the selected set for each new tag.
- An optional plugin remains outside publication until its admission and listing material meet its product contract.

## Integration provenance

The shared release and hosting branch recorded this decision as ADR-0084, `0084-release-affected-plugins-through-one-protected-pipeline`, while main adopted separate decisions under that identity. This record adopts the unchanged decision as ADR-0086. The original remains available at [the exact PR revision](https://github.com/stark-ai-de/agent-skills/blob/6a21ca0115775232dc6092f92e62a2e1c77b336a/docs/adrs/0084-release-affected-plugins-through-one-protected-pipeline.long.md). The Decision text and SHA-256 `ce0d71c581cd1c05458db3eaad69678af802319201983d3ad3e563ebae284a72` are unchanged. Existing main ADR-0084 and ADR-0085 retain their identities and decisions.
