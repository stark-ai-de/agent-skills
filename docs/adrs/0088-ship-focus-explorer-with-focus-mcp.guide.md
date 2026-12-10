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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: ADR-0089
Guide verified: 2026-12-09
Gist: An independent static Focus Explorer ships through the Focus MCP project while the skill owns runtime routing.

Variants: [Short](0088-ship-focus-explorer-with-focus-mcp.short.md) · [Long, canonical](0088-ship-focus-explorer-with-focus-mcp.long.md) · **Guide**

This guide is non-normative. [Long](0088-ship-focus-explorer-with-focus-mcp.long.md) is authoritative.

## How to apply

Build Explorer through the Focus workspace and include its static output in the MCP public directory. Treat the reviewed baseline and candidate definitions as different revisions.

## Verification

Run the Explorer and Focus MCP checks. Verify the prepared artifact contains the Explorer entry and its relative assets. Observe production delivery after separately authorized deployment.

## Revisit

Record a successor ADR for changes to deployment or routing ownership.
