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
Variant: Long
Canonical variant: Long
Supersedes: ADR-0088
Superseded by: None
Guide verified: 2026-12-09
Gist: One Focus-owned Auto tree drives the Explorer and the distributed skill instructions.

Variants: [Short](0089-use-the-focus-auto-tree-as-routing-source.short.md) · **Long, canonical** · [Guide](0089-use-the-focus-auto-tree-as-routing-source.guide.md)

## Decision

The Focus-owned Auto decision tree defines the routing policy for Focus Mode. Focus Explorer consumes this definition directly, and the distributable Focus Mode skill contains instructions generated from it. Run the instructions in the existing model turn. Changes to the active tree go through source review and routing validation. Keep alternate workbench variants separate from the active tree. Build Focus Explorer as a separate static Solid 2 workspace package using UI SDK and serve it under /explorer/ from Focus MCP.

## Why

The active Explorer tree includes routing choices that the skill previously handled differently. Sharing the definition makes a policy change visible in both outputs.

## Options

Hand-maintained instructions require a second policy edit. A required routing tool would introduce an additional dependency for every Auto turn.

## Consequences

Graph validation and package checks protect the shared structure. Model trials observe how a specific configuration applies the instructions. ADR-0083 governs the five reviewed profile references. The existing Focus MCP build delivers the static Explorer assets and browser-local workbench.

## Integration provenance

The Focus branch first recorded this decision as ADR-0085, `0085-use-the-focus-auto-tree-as-routing-source`, before main assigned those identities to separate quality and runtime decisions. The original record remains available at [the original PR revision](https://github.com/stark-ai-de/agent-skills/blob/c2085ecf19461b9779e03bcc2840ae95b693ce45/docs/adrs/0085-use-the-focus-auto-tree-as-routing-source.long.md). PR235 subsequently adopted the unchanged decision as ADR-0087; that record remains available at [the earlier adoption revision](https://github.com/stark-ai-de/agent-skills/blob/a6f3da855e2530d01015aa6dd8a6bd001513e37c/docs/adrs/0087-use-the-focus-auto-tree-as-routing-source.long.md).

Main has since adopted separate release and hosting decisions as ADR-0086 and ADR-0087. This record therefore adopts the unchanged Focus decision under the repository-wide identity ADR-0089. The Decision text and its SHA-256 `5c04c445af09b33a85a2e8da87bac1b82085e6d746da05498f69891b761a512b` are unchanged. The Explorer-to-Auto-tree succession is preserved as ADR-0088 to ADR-0089; existing main ADR-0084 through ADR-0087 retain their identities and content.
