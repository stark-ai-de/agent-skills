# ADR-0088: Ship Focus Explorer with Focus MCP

ID: ADR-0088
Title: Ship Focus Explorer with Focus MCP
Status: Superseded
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: frontend
Tags: focus, frontend, solid, mcp, deployment
Applies when: Building or distributing Focus Explorer.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: ADR-0089
Guide verified: 2026-12-09
Gist: An independent static Focus Explorer ships through the Focus MCP project while the skill owns runtime routing.

Variants: [Short](0088-ship-focus-explorer-with-focus-mcp.short.md) · **Long, canonical** · [Guide](0088-ship-focus-explorer-with-focus-mcp.guide.md)

## Decision

Build Focus Explorer as a separate static Solid 2 workspace package using UI SDK. Serve its built assets under /explorer/ from the existing Focus MCP project. The canonical Focus skill owns runtime routing. Explorer definitions describe the current policy and candidate variants. A tested candidate becomes authoritative through a deliberate change to the canonical skill.

## Why

Users can inspect and compare routing without adding an execution service for the frontend. A shared deployment uses the existing protected release flow.

## Options

An independent deployment would add a second hosting lifecycle. Generating the live skill from the first experimental data model would couple draft changes to the runtime contract.

## Consequences

The MCP build includes the static asset build and checks its delivery. Browser-local imports and review results stay outside the service. ADR-0017 continues to govern the catalog site.

## Integration provenance

The Focus branch first recorded this decision as ADR-0084, `0084-ship-focus-explorer-with-focus-mcp`, before main assigned those identities to separate quality and runtime decisions. The original record remains available at [the original PR revision](https://github.com/stark-ai-de/agent-skills/blob/c2085ecf19461b9779e03bcc2840ae95b693ce45/docs/adrs/0084-ship-focus-explorer-with-focus-mcp.long.md). PR235 subsequently adopted the unchanged decision as ADR-0086; that record remains available at [the earlier adoption revision](https://github.com/stark-ai-de/agent-skills/blob/a6f3da855e2530d01015aa6dd8a6bd001513e37c/docs/adrs/0086-ship-focus-explorer-with-focus-mcp.long.md).

Main has since adopted separate release and hosting decisions as ADR-0086 and ADR-0087. This record therefore adopts the unchanged Focus decision under the repository-wide identity ADR-0088. The Decision text and its SHA-256 `19e69e97c78e69004a068b8d1775cdfefb9f79270cb08020eb511ee5b4429574` are unchanged. The Explorer-to-Auto-tree succession is preserved as ADR-0088 to ADR-0089; existing main ADR-0084 through ADR-0087 retain their identities and content.
