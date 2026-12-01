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
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: One independently identified Focus plugin ships canonical skills and a real Reader MCP from its first release.

Variants: [Short](0082-ship-focus-with-reader-and-mcp-from-the-first-release.short.md) · **Long, canonical** · [Guide](0082-ship-focus-with-reader-and-mcp-from-the-first-release.guide.md)

## Decision

Distribute stark AI Focus as one independently identified plugin in this repository, with its two canonical productivity skills and a useful selected-text Reader backed by MCP from the first release. Its product source manifest owns identity, version, membership and remote service configuration. The Reader service and UI reuse the independently versioned Bionic Reading pure formatter; server implementation, deployment and operational evidence belong to `packages/focus-mcp/`, separately from the generated plugin archive. The initial service is stateless, anonymous and read-only over HTTPS, processes only explicitly selected input, and keeps no user account database or content history. Conversational skill preferences remain independently usable without a service call or local executor. Existing Developer identities, profile membership and release contracts remain unchanged. Candidate admission, artifact validation, native observation, service deployment and public publication retain distinct evidence and authorization boundaries.

## Why

The maintainer requested a separate plugin with a broader name and room for future presentation or task-support workflows, then explicitly selected the Reader with MCP for the first publication. A real selected-text Reader gives the service useful initial scope. The current [OpenAI submission contract](https://developers.openai.com/plugins/deploy/submission) requires an MCP server in the initial ZIP and does not support adding it to an existing skills-only plugin; the selected first-release contract therefore contains the service from the start.

Repository co-location provides shared review and canonical ownership while plugin, formatter and deployment evidence remain distinct. Existing Developer profiles serve a different workflow scope and retain their accepted identities and protected release subjects. The new Focus product follows its own current packaging contract rather than copying the older product's compatibility generator.

## Options

- Chosen: One independently identified Focus plugin with two canonical skills and a qualified selected-text Reader MCP in its first release.
- Rejected for this product: Publish a skills-only MVP and add a separate Tools companion later. The maintainer selected the combined first-release identity.
- Rejected: Deploy an empty server to reserve a future option, copy the formatter into the service, or bundle server execution into the ChatGPT plugin archive.
- Rejected: Fold personal presentation workflows into the existing Developer products or silently change their release membership.
- Deferred: Persistent preferences, cross-device synchronization, task history, timers, reminders and account-backed features. Each needs its own demonstrated requirement and reviewed state/authentication contract.

## Consequences

- Good: Canonical skills remain independently installable in compatible agents; the Reader consumes the shared formatter through its public API.
- Good: Conversational focus/Bionic preferences do not require a tool call, while explicit Reader requests have a concrete deterministic service path.
- Tradeoff: First publication requires service operation, UI qualification, endpoint configuration and deployment evidence in addition to the package and skill checks.
- Risk: Anonymous processing needs bounded input, concurrency and rate controls, safe rendering and observability that excludes submitted text. The parent specification owns these details.
- Risk: Plugin installation could be mistaken for automatic formatting of all conversations or durable preferences. Report each route's scope and qualify actual Chat/Work behavior separately.

## Follow-up

Implement the [Focus specification](../specs/focus-plugin-spec.md), retaining the child [Bionic specification](../specs/bionic-reading-spec.md) and [implementation plan](../specs/bionic-reading-implementation-plan.md). The working identity is stark AI Focus / stark-ai-focus; first publication still requires identity checks and separate authorization. Implement the explicit Reader tool route independently from the four Bionic installation/conversation workflows. Opening the Reader does not enable either skill or write local configuration.

The initial Reader supplies original/formatted preview, formatting controls and explicit copy actions. Its `open_reader` and `format_text` tools share the pure formatter; no input is fetched from a URL or inferred from the full transcript. The service keeps application behavior stateless and qualifies the negotiated MCP transport version on actual target hosts. Preference and task synchronization remain outside the initial contract.

This record is Proposed and excluded from the accepted-decision lock. The maintainer's first-release selection revises this proposed record before implementation; it does not rewrite an accepted decision. Create the correctly typed candidate/draft with MCP configuration from the beginning; do not assume an existing skills-only draft converts in place. Bind the first-publication handoff to the exact plugin archive, service build, formatter version and qualified UI resource.

The [Focus router dependency decision](0083-bundle-reviewed-focus-profile-dependencies.long.md) governs generated profiles. Bionic emphasis and the selected-text Reader have separate activation and state.
