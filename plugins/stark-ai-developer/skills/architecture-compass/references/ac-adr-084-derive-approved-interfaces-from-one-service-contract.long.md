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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Reuse the operation schema while controlling exposure and authority per interface.

Variants: [Short](ac-adr-084-derive-approved-interfaces-from-one-service-contract.short.md) · **Long, canonical** · [Guide](ac-adr-084-derive-approved-interfaces-from-one-service-contract.guide.md)

## Context

HTTP routes, typed clients, command-line tools and agent tools can drift when each redefines the same operation. Automatically exposing every route as an agent tool can make privileged actions reachable by a new audience.

## Decision

For each shared operation, name the authoritative schema, owner, stable identity, input, result, public errors and side effects. Keep business behavior in the owning service. Reuse an existing typed route, reviewed specification or equivalent local source. Preserve compatibility under AC-ADR-021.

- Select HTTP, OpenAPI, SDK, CLI and MCP surfaces separately by consumer need. Record which operations and fields each audience may discover and invoke. Exclude unreviewed operations by default. Keep client entrypoints free of server internals and secrets under AC-ADR-007.
- Derive schemas and clients from the owned contract where practical. Where protocols differ, document intentional narrowing and verify adapter behavior against the same examples. Keep transport-specific parsing, pagination, errors and output formatting explicit.
- Allowlist agent tools individually. A published schema, typed client or generated tool grants no access. Validate untrusted input, enforce identity, tenant and object authorization in the trusted service and apply the approval, idempotency, audit and timeout requirements of AC-ADR-010, AC-ADR-016 and AC-ADR-019.
- Test allowed and denied calls, sanitized failures, schema drift and the exact operation inventory for each public surface. Block incompatible or accidental exposure until resolved. Version and roll back affected consumers together where compatibility requires it.

An interface proposal authorizes no publication, installation, external call or additional tool access.

## Consequences

Clients can share types and failure semantics while each audience receives a deliberate subset. Adapters still need independent authorization and compatibility tests.
