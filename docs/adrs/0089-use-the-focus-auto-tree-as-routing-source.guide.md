# ADR-0089: Use the Focus Auto tree as routing source

ID: ADR-0089
Title: Use the Focus Auto tree as routing source
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: frontend
Tags: focus, routing, skills, frontend, mcp
Applies when: Changing or distributing Focus Auto routing.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: ADR-0088
Superseded by: None
Guide verified: 2026-12-09
Gist: One Focus-owned Auto tree drives the Explorer and the distributed skill instructions.

Variants: [Short](0089-use-the-focus-auto-tree-as-routing-source.short.md) · [Long, canonical](0089-use-the-focus-auto-tree-as-routing-source.long.md) · **Guide**

This guide is non-normative. [Long](0089-use-the-focus-auto-tree-as-routing-source.long.md) is authoritative.

## How to apply

Change the active tree and regenerate the skill instructions in the same change. Keep expected example paths explicit and review their diffs. Historical workbench IDs and revisions identify prior routing.

## Verification

Check graph integrity, the generated skill, packaged instructions and observed model responses.

## Revisit

Revisit this decision if routing moves out of the model turn or the Explorer changes its delivery boundary.
