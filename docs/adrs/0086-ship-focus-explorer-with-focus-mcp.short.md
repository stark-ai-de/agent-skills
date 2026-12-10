# ADR-0086: Ship Focus Explorer with Focus MCP

ID: ADR-0086
Title: Ship Focus Explorer with Focus MCP
Status: Superseded
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: frontend
Tags: focus, frontend, solid, mcp, deployment
Applies when: Building or distributing Focus Explorer.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: ADR-0087
Guide verified: 2026-12-09
Gist: An independent static Focus Explorer ships through the Focus MCP project while the skill owns runtime routing.

Variants: **Short** · [Long, canonical](0086-ship-focus-explorer-with-focus-mcp.long.md) · [Guide](0086-ship-focus-explorer-with-focus-mcp.guide.md)

## Decision

Build Focus Explorer as a separate static Solid 2 workspace package using UI SDK. Serve its built assets under /explorer/ from the existing Focus MCP project. The canonical Focus skill owns runtime routing. Explorer definitions describe the current policy and candidate variants. A tested candidate becomes authoritative through a deliberate change to the canonical skill.

## Context

The same Explorer supports a user guide and a review workbench.

## Consequences

The protected MCP build includes static assets. Browser-local evaluation is independent of the service.
