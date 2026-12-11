# ADR-0090: Keep editable plugin families in canonical source homes

ID: ADR-0090
Title: Keep editable plugin families in canonical source homes
Status: Proposed
Date: 2026-12-11
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: plugins, ownership, packaging
Applies when: Authoring plugin descriptors, assets and guides or deriving product discovery
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-11
Gist: Each plugin family has one editable source home and an explicit pointer shared by packaging and product discovery.

Variants: **Short** · [Long, canonical](0090-keep-editable-plugin-families-in-canonical-source-homes.long.md) · [Guide](0090-keep-editable-plugin-families-in-canonical-source-homes.guide.md)

## Decision

Keep one editable home per plugin family under `plugin-sources/`, with a pointer-only descriptor registry. Resolve historical pointers from the inspected revision and use the legacy mapping only when that revision has no registry. Keep canonical shared skills, runtime packages, policies and pinned external artifacts at their owning paths. Preserve the generated portable install target and use deterministic compatibility outputs for required public asset URLs.

## Context

Generated installation packages and editable descriptors previously shared one directory.

## Consequences

- Family homes link to their shared owners and generated distributions.
- Consumers must validate pointers and maintain the selected input closure.
