# ADR-0085: Consolidate compatible MCP hosting with native Vercel routing

ID: ADR-0085
Title: Consolidate compatible MCP hosting with native Vercel routing
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: mcp, vercel, hosting, compatibility
Applies when: Consolidating hosted MCP functions and review assets.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-09
Gist: Use one Vercel project for compatible MCP services and static review assets.

Variants: [Short](0085-consolidate-compatible-mcp-hosting-with-native-vercel-routing.short.md) · **Long, canonical** · [Guide](0085-consolidate-compatible-mcp-hosting-with-native-vercel-routing.guide.md)

## Decision

Use one Git-connected Vercel project for compatible repository-owned MCP production services and review assets. Give it one public entry domain with product-specific routes. Use native Vercel host and path rules and separate product functions. Preserve deployed MCP URLs, OAuth issuers, token audiences and reviewer URLs through compatible routes or retained aliases. Keep product data, credentials, tool catalogs and independently versioned UI resources within their owning service. Promote a tested Vercel Git deployment by its deployment ID. The Focus handoff records the deployed revision, deployment identity and relevant interface and UI evidence separately from its plugin ZIP. Focus uses Vercel rollback to a compatible deployment. Publish a common package only for implemented code with a matching contract and multiple concrete consumers. Moving a separately owned service requires a supported source boundary and verified isolation. A service whose existing contract cannot be preserved remains on its current deployment.

## Why

The public catalog contains anonymous MCP services and an account-scoped Ads service. Server Connector has its own source and identity boundary. A shared Vercel deployment reduces project and media maintenance while a hostname change, shared environment or shared rollback may change the effects of a failure.

## Options

- Chosen: Native host and path routing to independent product handlers, with staged migration.
- Rejected: Build a shared agent gateway, central OAuth provider, shared database or private-code mirror to force project-count reduction.

## Consequences

- Compatible services share production deployment and rollback scope.
- Legacy hostname and reviewer dependency verification is required before retiring any project.
- A private source module and an OAuth service retain their isolation requirements.
