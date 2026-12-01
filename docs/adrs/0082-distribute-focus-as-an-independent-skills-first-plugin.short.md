# ADR-0082: Distribute Focus as an independent skills-first plugin

ID: ADR-0082
Title: Distribute Focus as an independent skills-first plugin
Status: Proposed
Date: 2026-12-01
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: focus, plugins, skills, productivity, ownership, distribution
Applies when: Implementing or distributing the independent Focus plugin or an optional service companion.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: An independent skills-first Focus plugin packages canonical productivity skills, with optional services owned separately.

Variants: **Short** · [Long, canonical](0082-distribute-focus-as-an-independent-skills-first-plugin.long.md) · [Guide](0082-distribute-focus-as-an-independent-skills-first-plugin.guide.md)

## Decision

Distribute stark AI Focus as an independently identified skills-first plugin in this repository, built from its own product source manifest and unchanged canonical productivity skills. Keep the Bionic Reading runtime independently versioned and preserve existing Developer product identities, profile membership and release contracts. The initial Focus product requires neither an MCP service nor a local executor. After its skills-only publication, any useful MCP expansion is a separately reviewed optional companion product with service-orchestration instructions rather than duplicate base skills; do not assume the published identity can migrate in place. Canonical skills, generated distributions, optional service operation and publication evidence retain separate ownership.

## Context

The requested plugin should group reading and attention-friendly workflows beyond Bionic Reading and work conversationally in ChatGPT Web. Instructions alone supply the initial value; a service is justified only by a specific capability such as deterministic selected-text formatting or authenticated preference synchronization.

## Consequences

- Good: One broadly named product can add qualified original skills without duplicating their sources or changing the formatter runtime's identity.
- Tradeoff: Focus needs its own packaging, qualification and publication evidence.
- Risk: A later MCP feature may need a distinct companion listing because the current submission flow does not support adding MCP to an already published skills-only plugin.

Follow the [Focus specification](../specs/focus-plugin-spec.md). This decision remains Proposed; no plugin, service or public listing is created by the documentation PR.
