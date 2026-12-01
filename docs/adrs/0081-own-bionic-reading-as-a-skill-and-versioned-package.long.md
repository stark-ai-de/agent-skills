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
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: Keep one portable workflow and one independently versioned Bionic Reading runtime in this repository.

Variants: [Short](0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) · **Long, canonical** · [Guide](0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)

## Decision

Keep the canonical Bionic Reading workflow in this repository's skill catalog and own its renderer, host adapters, installer and prompt template in one separately versioned workspace package at `packages/bionic-reading/`, proposed as `@stark-ai/bionic-reading`. The skill consumes an explicitly qualified package release without depending on repository-relative source paths or maintaining a second implementation. Runtime package releases have their own version, changelog and component tag; existing catalog/profile release identities and publication contracts remain unchanged. Candidate admission, runtime qualification, package publication and plugin inclusion remain separate recorded decisions and evidence boundaries.

## Why

The maintainer selected a portable skill that installs the best supported integration for the executing or explicitly selected agent. Its native renderer and reversible installer are software with their own runtime dependencies, tests and compatibility requirements. An installed skill cannot assume that the repository's `packages/` directory accompanies it.

The repository already owns independently executable packages alongside canonical skills, as documented in [services](../services.md). Co-location permits atomic review of the workflow, package API and compatibility evidence without forcing one release version or distribution payload. The separate SSH producer is a valid boundary for that product, not a requirement that every new runtime start in another repository.

## Options

- Chosen: One skill plus one independently versioned workspace package in this repository. It preserves a clear runtime boundary and enables coordinated changes with existing ownership and quality checks.
- Rejected for the initial scope: A separate Bionic Reading repository. Independent release identity alone does not require separate source ownership; a new repository would add cross-repository coordination before a separate product/team exists.
- Rejected: Executable implementations copied into each host-specific skill. Copies would drift and complicate updates, tests and ownership-aware removal.
- Rejected: A skill that imports sibling package source directly. Standalone skill discovery/installation does not guarantee that source is present.
- Rejected: Coupling every runtime patch to the root catalog version or embedding the runtime into every plugin archive. Those distributions have separate existing contracts.

## Consequences

- Good: A single canonical template and implementation can serve the skill, native Pi installation and direct CLI users.
- Good: Package consumers can install the compiled runtime without the skill catalog or development toolchain.
- Tradeoff: Independent package preparation must be tested against root-only assumptions in current release scripts.
- Tradeoff: A skill/package compatibility declaration must be maintained as the hosts evolve.
- Risk: A package can be published before the skill points to it, or a skill can refer to an unavailable release; clean install and release handoff checks must detect these mismatches.

## Follow-up

The maintainer requested a detailed public specification and PR on 2026-12-01 after selecting the monorepo approach. This record proposes its durable ownership boundary; it is not acceptance, implementation proof, package-name reservation, permission to modify a personal agent profile, publication authority or merge approval.

Follow the [specification](../specs/bionic-reading-spec.md) and [implementation plan](../specs/bionic-reading-implementation-plan.md). The broader [Focus plugin](../specs/focus-plugin-spec.md) is a distribution consumer of this canonical skill; its identity and composition are a separate proposed decision. The runtime keeps its feature-specific package name. Keep the first skill candidate in the incubator unless a later explicit public-admission request selects direct public placement under the existing policy. Keep this Proposed record out of the decision lock until maintainers accept it through the repository's normal process.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
