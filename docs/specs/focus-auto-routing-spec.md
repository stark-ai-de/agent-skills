# Focus Auto routing implementation spec

Status: Approved

## Goal

Use the active Focus Explorer decision tree as the authority for the installed Focus Mode skill. Implement [ADR-0085](../adrs/0085-use-the-focus-auto-tree-as-routing-source.short.md) ([Long, canonical](../adrs/0085-use-the-focus-auto-tree-as-routing-source.long.md) · [Guide](../adrs/0085-use-the-focus-auto-tree-as-routing-source.guide.md)) after the maintainer's plan approval. ADR-0084 described the earlier ownership model. ADR-0083 still governs the reviewed profile dependencies.

## Implementation

- Share the current Auto graph between Focus Explorer and the skill build. Preserve IDs, bilingual labels, branch order for navigation, and the 13 example traces. Encode branch conditions and actions explicitly. Generate the Auto section of the candidate skill and reject stale packaged content. Keep the comparison workbench's prior skill variant labeled with its historical revision.
- Route in the model turn. On authorized implementation work, choose Ponytail lite, full or ultra according to scope and flexibility, with a scope question only when the user must decide. Route each output part through the graph after applying explicit scoped controls. Preserve required wording, fields, evidence, uncertainty, warnings, and authorizations. Use ordinary prose only when even clear structure would distort a material point. Require compatible language, reliable understanding and a concrete benefit for Megacave.
- For mixed coding and human-facing output, show both choices in the Focus status line. Keep exact-only output, machine-readable handoffs and selected Reader text free of status lines. Preserve Reader tool routing and selected-text boundaries. Apply Bionic Reading as a human presentation layer and preserve ordinary Markdown sources for later agent use.
- Leave distribution on the existing candidate and protected deployment paths. Roll back by reverting the graph and its generated instructions together.

## Acceptance

- Validate all nodes, edges, targets, reachability, both locales, all four clarification paths, and the verification loop. Check the generated skill and every candidate package path. Update active documentation that duplicates or contradicts the shared rules.
- Run the 13 examples in both languages against the built candidate in isolated Codex conversations. Supply concrete passages, task context and small code fixtures. Include manual overrides, mixed output and the language gate for agent handoffs. Record host, model, package revision and actual outcomes. Distinguish tool invocations from local stubs and native rendering. Examine mismatches and report coverage limits.
- Run ADR validation, Explorer typecheck and tests, Focus MCP build and tests, Focus plugin validation, and the Focus router suite. Preserve the existing review and release gates.

## Handoff

Implement this spec in the linked PR worktree. Verify the shared tree, generated candidate, and Codex behavior. Update the existing PR with the reviewed change and verification evidence.
