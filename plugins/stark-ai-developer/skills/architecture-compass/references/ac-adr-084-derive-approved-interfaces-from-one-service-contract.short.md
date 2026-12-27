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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Reuse the operation schema while controlling exposure and authority per interface.

Variants: **Short** · [Long, canonical](ac-adr-084-derive-approved-interfaces-from-one-service-contract.long.md) · [Guide](ac-adr-084-derive-approved-interfaces-from-one-service-contract.guide.md)

## Decision summary

Keep one owned operation contract and derive only required interfaces. Explicitly allowlist MCP tools and other exposed operations. Validate and authorize every call at the trusted boundary, test contract parity and prevent unintended exposure.

## Consequences

Clients can share types and failure semantics while each audience receives a deliberate subset. Adapters still need independent authorization and compatibility tests.
