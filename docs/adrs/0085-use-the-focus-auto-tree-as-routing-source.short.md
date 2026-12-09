# ADR-0085: Use the Focus Auto tree as routing source

ID: ADR-0085
Title: Use the Focus Auto tree as routing source
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: frontend
Tags: focus, routing, skills, frontend, mcp
Applies when: Changing or distributing Focus Auto routing.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: ADR-0084
Superseded by: None
Guide verified: 2026-12-09
Gist: One Focus-owned Auto tree drives the Explorer and the distributed skill instructions.

Variants: **Short** · [Long, canonical](0085-use-the-focus-auto-tree-as-routing-source.long.md) · [Guide](0085-use-the-focus-auto-tree-as-routing-source.guide.md)

## Decision

The Focus-owned Auto decision tree defines the routing policy for Focus Mode. Focus Explorer consumes this definition directly, and the distributable Focus Mode skill contains instructions generated from it. Run the instructions in the existing model turn. Changes to the active tree go through source review and routing validation. Keep alternate workbench variants separate from the active tree. Build Focus Explorer as a separate static Solid 2 workspace package using UI SDK and serve it under /explorer/ from Focus MCP.

## Context

The active Explorer tree includes routing choices that the skill previously handled differently.

## Consequences

Package validation detects stale instructions. The comparison workbench retains versioned historical and candidate variants.
