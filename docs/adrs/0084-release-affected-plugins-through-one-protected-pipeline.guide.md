# ADR-0084: Release affected plugins through one protected pipeline

ID: ADR-0084
Title: Release affected plugins through one protected pipeline
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: quality-delivery
Tags: release, plugins, artifacts, matrix
Applies when: Selecting or publishing plugin artifacts in the catalog release.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: ADR-0076, ADR-0077
Superseded by: None
Guide verified: 2026-12-09
Gist: Build affected plugin groups in one protected release pipeline.

Variants: [Short](0084-release-affected-plugins-through-one-protected-pipeline.short.md) · [Long, canonical](0084-release-affected-plugins-through-one-protected-pipeline.long.md) · **Guide**

This guide is non-normative. [Long](0084-release-affected-plugins-through-one-protected-pipeline.long.md) is authoritative.

## How to apply

Keep selection in a read-only step and use the exact artifacts produced by Validate. Use the existing release descriptor, workflow and historical fixtures to verify the selected membership and artifact identity.

## Verification

Run the owning CI checks and verify the actual artifact or deployed route.

## Revisit

Revisit when a provider constraint or measurable support burden changes the chosen boundary.
