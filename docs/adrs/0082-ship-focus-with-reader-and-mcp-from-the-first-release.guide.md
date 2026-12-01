# ADR-0082: Ship Focus with Reader and MCP from the first release

ID: ADR-0082
Title: Ship Focus with Reader and MCP from the first release
Status: Proposed
Date: 2026-12-01
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: focus, plugins, skills, reader, mcp, ownership, distribution
Applies when: Implementing or distributing Focus or operating its Reader service.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: One independently identified Focus plugin ships canonical skills and a real Reader MCP from its first release.

Variants: [Short](0082-ship-focus-with-reader-and-mcp-from-the-first-release.short.md) · [Long, canonical](0082-ship-focus-with-reader-and-mcp-from-the-first-release.long.md) · **Guide**

This guide is non-normative. [Long](0082-ship-focus-with-reader-and-mcp-from-the-first-release.long.md) is the authoritative proposed decision.

## How to apply

- Keep the two canonical skill candidates under `incubator/skills/productivity/`; admit them explicitly before public packaging under `skills/productivity/`.
- Own Focus identity and membership in `plugins/stark-ai-focus.source.json`; generate the root-manifest package from canonical skill trees plus generated profile references and notices, with its required remote MCP configuration.
- Own the Reader MCP implementation, UI and deployment evidence under `packages/focus-mcp/`. Consume the public Bionic formatter; do not copy it or import installer internals.
- Keep the explicit Reader tool route separate from conversation preferences and local-agent installation. Opening the Reader neither enables a mode nor changes a local profile.
- Include the useful Reader in the first qualified release. Keep synchronization, account state and reminders deferred; preserve existing Developer generators, versions and release subjects.

## Verification

- Run the repository ADR validator and formatter for this proposed triplet and index.
- Apply the acceptance criteria in the [Focus specification](../specs/focus-plugin-spec.md), including actual Chat and Work observations, safe Reader rendering and service failure behavior.
- Compare bundled canonical skill and metadata bytes; verify exact membership, initial MCP configuration, package provenance, reproducibility and unchanged existing-product outputs.
- Verify selected-text-only processing, bounded inputs, no content persistence/logging and the actual negotiated MCP transport on each claimed host.
- Before first publication, bind source revision, exact ZIP digest, deployed service build, formatter version, UI resource, scans and installation observations to the chosen product version.

## Current references

- [Repository service and product ownership](../services.md).
- [OpenAI package guide](https://developers.openai.com/plugins/build/plugins).
- [OpenAI MCP server guide](https://developers.openai.com/plugins/build/mcp-server).
- [OpenAI Reader UI guide](https://developers.openai.com/plugins/build/chatgpt-ui).
- [OpenAI submission rules](https://developers.openai.com/plugins/deploy/submission).
- [Bionic implementation plan](../specs/bionic-reading-implementation-plan.md).

## Revisit

Review a successor decision if source ownership moves to another repository, the product identity splits, account-backed storage is added, or shared canonical/runtime ownership changes. Recheck mutable platform support before qualifying a new distribution. This guide's date records design/source inspection, not a live plugin installation or service deployment.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
