# AC-ADR-084: Derive approved interfaces from one service contract

ID: AC-ADR-084
Title: Derive approved interfaces from one service contract
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: target-repository
Category: backend
Tags: api, contracts, openapi, sdk, cli, mcp
Applies when: Exposing a service operation through more than one client or transport.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Reuse the operation schema while controlling exposure and authority per interface.

Variants: [Short](ac-adr-084-derive-approved-interfaces-from-one-service-contract.short.md) · [Long, canonical](ac-adr-084-derive-approved-interfaces-from-one-service-contract.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The canonical Long decision controls.

### Work from the operation outward

For an Elysia service, use the validated route contract for a compatible [Eden client](https://elysiajs.com/eden/overview) and a reviewed [OpenAPI document](https://spec.openapis.org/oas/latest.html) when a consumer needs one. A repository with a specification-first workflow can instead generate handlers and clients from its existing specification. Keep one source of truth.

| Operation      | Web client                 | CLI                                          | MCP                                                             |
| -------------- | -------------------------- | -------------------------------------------- | --------------------------------------------------------------- |
| Search catalog | Typed read with pagination | Optional read command for an identified user | Allowlisted search with a bounded page size and selected fields |
| Delete item    | Authorized admin action    | Omitted until requested                      | Absent from both discovery and invocation                       |

Regenerate artifacts from a clean checkout and check for drift. Run shared fixtures for success, malformed input, missing identity and an object in another tenant. Test that an omitted operation cannot be called by guessing its name. For a separately approved write, replay a request and check the idempotency and audit outcome.

[Hyper Blood](https://github.com/tunnckoCoreHQ/hyper-blood) illustrates generating several interfaces from one description. The pattern can be used without adopting Blood. Review [MCP tool discovery and invocation](https://modelcontextprotocol.io/specification/latest/server/tools) against the negotiated protocol version.
