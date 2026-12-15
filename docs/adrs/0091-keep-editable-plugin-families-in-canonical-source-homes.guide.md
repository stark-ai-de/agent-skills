# ADR-0091: Keep editable plugin families in canonical source homes

ID: ADR-0091
Title: Keep editable plugin families in canonical source homes
Status: Proposed
Date: 2026-12-11
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: plugins, ownership, packaging
Applies when: Authoring plugin descriptors, assets and guides or deriving product discovery
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-11
Gist: Each plugin family has one editable source home and an explicit pointer shared by packaging and product discovery.

Variants: [Short](0091-keep-editable-plugin-families-in-canonical-source-homes.short.md) · [Long, canonical](0091-keep-editable-plugin-families-in-canonical-source-homes.long.md) · **Guide**

This guide is non-normative. [Long](0091-keep-editable-plugin-families-in-canonical-source-homes.long.md) is the authoritative decision; if this guidance conflicts with it, follow Long.

## How to apply

- Change the family descriptor, guide or original artwork in its editable home.
- Follow the family maintainer map to edit shared code or skills at their canonical owners.
- Regenerate the affected output with its owning command.

## Verification

- Run `pnpm run validate:plugin-sources` and `pnpm run validate:plugin-catalog`.
- Run projection and reproducibility checks when selected packaging inputs change.

## Current references

- [Protected release pipeline](0086-release-affected-plugins-through-one-protected-pipeline.short.md)
- [Shared listing identity](0044-centralize-listing-identity-and-catalog-derivations.short.md)

## Revisit

Create a successor ADR when the ownership decision changes.
