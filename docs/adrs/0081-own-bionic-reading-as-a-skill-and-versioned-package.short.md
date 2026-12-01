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
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: Keep one portable workflow and one independently versioned Bionic Reading runtime in this repository.

Variants: **Short** · [Long, canonical](0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · [Guide](0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)

## Decision

Keep the canonical Bionic Reading workflow in this repository's skill catalog and own its renderer, host adapters, installer and prompt template in one separately versioned workspace package at `packages/bionic-reading/`, proposed as `@stark-ai/bionic-reading`. The skill consumes an explicitly qualified package release without depending on repository-relative source paths or maintaining a second implementation. Runtime package releases have their own version, changelog and component tag; existing catalog/profile release identities and publication contracts remain unchanged. Candidate admission, runtime qualification, package publication and plugin inclusion remain separate recorded decisions and evidence boundaries.

## Context

The feature includes both a portable agent workflow and executable integrations that must be installable without the repository. The existing workspace already separates canonical skills from executable packages. Keeping their sources together permits one reviewed change to update the workflow and runtime contract.

## Consequences

- Good: One source owner avoids divergent renderer, installer and prompt copies.
- Tradeoff: Package release automation must be qualified alongside the existing root catalog automation.
- Risk: Treating co-location as release coupling could alter catalog/profile artifacts or make installed skills depend on unavailable sibling source files.

See the [implementation specification](../specs/bionic-reading-spec.md) for capability selection, configuration ownership, host evidence and acceptance criteria. This record remains Proposed until maintainer acceptance.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
