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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-15
Gist: Every public plugin skill has a standalone public source.

Variants: [Short](0090-require-standalone-skills-for-public-plugin-releases.short.md) · [Long, canonical](0090-require-standalone-skills-for-public-plugin-releases.long.md) · **Guide**

This guide is non-normative. [Long](0090-require-standalone-skills-for-public-plugin-releases.long.md) is the authoritative decision; if this guidance conflicts with it, follow Long.

## How to apply

Admit each entry point under `skills/` and reference it from the plugin descriptor. Keep internal profile extracts under their owning skill.

## Verification

Run `pnpm run validate:skills` and the owning plugin checks. Verify standalone installs from a clean checkout before release.

## Revisit

Review when introducing a new plugin source format or distribution channel.
