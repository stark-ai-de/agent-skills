# ADR-0084: Ship Focus Explorer with Focus MCP

ID: ADR-0084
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
Superseded by: ADR-0085
Guide verified: 2026-12-09
Gist: An independent static Focus Explorer ships through the Focus MCP project while the skill owns runtime routing.

Variants: [Short](0084-ship-focus-explorer-with-focus-mcp.short.md) · **Long, canonical** · [Guide](0084-ship-focus-explorer-with-focus-mcp.guide.md)

## Decision

Build Focus Explorer as a separate static Solid 2 workspace package using UI SDK. Serve its built assets under /explorer/ from the existing Focus MCP project. The canonical Focus skill owns runtime routing. Explorer definitions describe the current policy and candidate variants. A tested candidate becomes authoritative through a deliberate change to the canonical skill.

## Why

Users can inspect and compare routing without adding an execution service for the frontend. A shared deployment uses the existing protected release flow.

## Options

An independent deployment would add a second hosting lifecycle. Generating the live skill from the first experimental data model would couple draft changes to the runtime contract.

## Consequences

The MCP build includes the static asset build and checks its delivery. Browser-local imports and review results stay outside the service. ADR-0017 continues to govern the catalog site.
