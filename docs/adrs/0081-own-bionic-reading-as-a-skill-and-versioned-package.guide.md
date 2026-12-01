# ADR-0081: Own Bionic Reading as a skill and versioned package

ID: ADR-0081
Title: Own Bionic Reading as a skill and versioned package
Status: Proposed
Date: 2026-12-01
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: bionic-reading, skills, runtime, packages, ownership, releases
Applies when: Implementing or distributing the Bionic Reading skill, renderer or installer.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: Keep one portable workflow and one independently versioned Bionic Reading runtime in this repository.

Variants: [Short](0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) · [Long, canonical](0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · **Guide**

This guide is non-normative. [Long](0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) is the authoritative proposed decision; if this guidance conflicts with it, follow Long.

## How to apply

- Keep the candidate workflow under `incubator/skills/productivity/bionic-reading/` until public admission; keep executable source and the prompt template under `packages/bionic-reading/`.
- Follow the [specification](../specs/bionic-reading-spec.md) for the initial host matrix, public interfaces, configuration ownership and exact qualification limits. Follow the [Focus parent contract](../specs/focus-plugin-spec.md) for the separate plugin and its ChatGPT Web route; preserve the feature-specific runtime identity.
- Build an independently installable package and prove it works from its packed artifact in a clean directory.
- Make the installed skill select a qualified package release. Do not import `../../packages/` or reference an ephemeral local checkout.
- Add component-specific release preparation only with tests preserving the current root catalog/profile release contracts. Do not publish from an ordinary PR workflow.
- At actual skill admission, update canonical sources and selected manifests, then regenerate plugin projections; do not edit generated copies by hand.

## Verification

- Run `pnpm run validate:adrs` for the decision triplet/index, and the repository formatter for changed Markdown.
- During implementation, use the package and host acceptance matrix from the specification. Package tests are not evidence of native client loading.
- During release work, prove a package-only change leaves the root catalog release identity and existing profile assets unchanged; verify package exports and dependency closure from the tarball.
- The guide review date records source/design inspection. No runtime, host installation or package release was observed for this Proposed feature.

## Current references

- [Repository services and package ownership](../services.md).
- [Spec persistence and public-source policy](../specs.md).
- [Bionic Reading implementation plan](../specs/bionic-reading-implementation-plan.md).
- [Pi package contract at the reviewed release](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/docs/packages.md).

## Revisit

Create a new ADR that supersedes this record if ownership moves to a separate repository, independent consumers require package decomposition, or package/catalog publication coupling changes. For an accepted decision, update both sides of any supersession without rewriting the locked decision text.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
