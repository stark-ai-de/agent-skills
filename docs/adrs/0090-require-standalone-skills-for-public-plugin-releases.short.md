# ADR-0090: Require standalone skills for public plugin releases

ID: ADR-0090
Title: Require standalone skills for public plugin releases
Status: Accepted
Date: 2026-12-15
Owner: stark-ai-de
Scope: repository
Category: governance
Tags: plugins, skills, release
Applies when: Releasing plugins with skill entry points.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-15
Gist: Every public plugin skill has a standalone public source.

Variants: **Short** · [Long, canonical](0090-require-standalone-skills-for-public-plugin-releases.long.md) · [Guide](0090-require-standalone-skills-for-public-plugin-releases.guide.md)

## Decision

Public plugin releases require every independently invocable bundled skill to be publicly installable from the same revision. Validate the canonical source, name and public metadata before release. Development packages may use internal candidates. Nested implementation references are outside the standalone catalog.

## Context

Plugin users should be able to install the same skills individually.

## Consequences

- Good: Public plugin entry points resolve to installable sources.
- Tradeoff: Public admission must precede or accompany plugin release.
- Risk: A new descriptor format needs matching validation before distribution.
