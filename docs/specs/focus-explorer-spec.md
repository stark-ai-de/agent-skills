# Focus Explorer implementation spec

Status: Approved

[Focus Auto routing](focus-auto-routing-spec.md) supersedes this spec’s original routing ownership and active-guide design. The workbench keeps the historical comparison.

## Goal

Offer a German and English guide to the existing Focus skill and a workbench for comparing routing proposals and independently generated answers.

## Implementation

- Create the private pnpm workspace package `packages/focus-explorer` with Solid 2, UI SDK and Vite. Read the upstream UI SDK skill and the installed package documentation. Keep the existing dependency admission policy.
- Define the current skill and three drafts (previous, revised, combined) as versioned data with stable rule, edge and result IDs. Interpret these definitions in a UI-independent evaluator. Both languages share the logic. Use the same trace for the diagram, step list and first-difference comparison. Reject dangling edges, cycles and unreachable nodes.
- Explain the current skill by default. Allow example selection, guided edits and custom prompts with user-selected facts. Distinguish Reader interaction and formatted Markdown, explicit profiles, exact artifacts, handoffs, Ponytail and post-profile Bionic emphasis. Label all simulated results. Preserve reusable Markdown sources.
- Export matched-run templates. Import externally generated answers and verify case, prompt, context, model, tools and revision provenance. Blind candidate labels and order through task, format, evidence and readability scoring. Allow ties, reveal after submission and export the review. Process user's imports locally in the browser.
- Deliver the entire static app at `/explorer/` through the existing Focus MCP build. Keep the current Focus skill authoritative. A future selection and promotion requires a deliberate skill revision. Production deployment follows the protected release process.

## Acceptance

- Compare twelve paired scenarios. Reserve four pairs for final verification. Cover command versus observed state, Reader versus rewrite, exact JSON versus a separate explanation, explicit Megacave, Ponytail, Bionic Reading, audience, required evidence and clarity.
- Demonstrate a rule reorder by data-only changes. Test graph validation, matching, anonymization, reveal and export. Verify both languages, narrow layout, keyboard access and the complete interaction in Windows Edge.
- Verify built assets at `/explorer/` alongside existing MCP, Reader and readiness checks. Include Explorer input paths in Focus CI. Compare observed responses with matching provenance and keep simulation results distinct.

## Architecture and evidence

Implements [ADR-0086](../adrs/0086-ship-focus-explorer-with-focus-mcp.short.md) ([Long, canonical](../adrs/0086-ship-focus-explorer-with-focus-mcp.long.md) · [Guide](../adrs/0086-ship-focus-explorer-with-focus-mcp.guide.md)). The existing matched evaluator lacks answer text and variant revision fields. Explorer stores these in its own versioned browser import format. The current Focus skill and deployment build are the reference sources for their respective boundaries. Dependency references are the [UI SDK installation docs](https://github.com/vercel-labs/ui/blob/main/apps/docs/content/docs/solid/installation.mdx) and package metadata.
