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
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-11
Gist: Each plugin family has one editable source home and an explicit pointer shared by packaging and product discovery.

Variants: [Short](0090-keep-editable-plugin-families-in-canonical-source-homes.short.md) · **Long, canonical** · [Guide](0090-keep-editable-plugin-families-in-canonical-source-homes.guide.md)

## Decision

Keep one editable home per plugin family under `plugin-sources/`, with a pointer-only descriptor registry. Resolve historical pointers from the inspected revision and use the legacy mapping only when that revision has no registry. Keep canonical shared skills, runtime packages, policies and pinned external artifacts at their owning paths. Preserve the generated portable install target and use deterministic compatibility outputs for required public asset URLs.

## Why

People choosing a product and maintainers changing its source need the same family boundaries. The registry supplies discovery while the owning schemas, release selection and observations retain their separate responsibilities.

## Options

- Chosen: family homes with shared owners and stable generated destinations.
- Rejected: moving generated install trees together with descriptors, which changes established install paths.

## Consequences

- Packaging reads the selected descriptor and actual inputs. Discovery can explicitly enumerate every family.
- Repository guides own installation prose and the site renders those sections.
- Historical release evidence and protected distribution identities retain their existing contracts.

## Follow-up

- Verify the registry, selected release closure and public compatibility links after source moves.
