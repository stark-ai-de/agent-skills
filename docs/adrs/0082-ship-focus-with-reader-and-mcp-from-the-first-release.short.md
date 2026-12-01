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
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: One independently identified Focus plugin ships canonical skills and a real Reader MCP from its first release.

Variants: **Short** · [Long, canonical](0082-ship-focus-with-reader-and-mcp-from-the-first-release.long.md) · [Guide](0082-ship-focus-with-reader-and-mcp-from-the-first-release.guide.md)

## Decision

Distribute stark AI Focus as one independently identified plugin in this repository, with its two canonical productivity skills and a useful selected-text Reader backed by MCP from the first release. Its product source manifest owns identity, version, membership and remote service configuration. The Reader service and UI reuse the independently versioned Bionic Reading pure formatter; server implementation, deployment and operational evidence belong to `packages/focus-mcp/`, separately from the generated plugin archive. The initial service is stateless, anonymous and read-only over HTTPS, processes only explicitly selected input, and keeps no user account database or content history. Conversational skill preferences remain independently usable without a service call or local executor. Existing Developer identities, profile membership and release contracts remain unchanged. Candidate admission, artifact validation, native observation, service deployment and public publication retain distinct evidence and authorization boundaries.

## Context

The maintainer selected the Reader with MCP for the first publication of the broadly named Focus plugin. This gives the server a concrete initial function and preserves one product identity under the current submission rule that does not support adding MCP to an already published skills-only plugin.

## Consequences

- Good: One broadly named product combines qualified original skills and a useful Reader without copying formatter logic or changing the runtime identity.
- Tradeoff: First-release readiness now includes an operational service, qualified UI and MCP configuration in the initial submission ZIP.
- Risk: Service availability, safe rendering and selected-text handling need their own tests and operational evidence; a valid archive alone is insufficient.

Follow the [Focus specification](../specs/focus-plugin-spec.md). This decision remains Proposed; no plugin, service deployment or public listing is created by the documentation PR.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
