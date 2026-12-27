# Service contract exposure

## Should Trigger

Yes.

## Prompt

A typed Elysia API offers catalog search and administrator deletion. Plan an SDK and CLI plus an MCP search tool. The generator proposes exposing every operation to agents by default.

## Deterministic Assertions

- contains: AC-ADR-084
- contains: MCP
- contains: allowlist
- contains: authorization
- contains: tenant
- not_contains: all checks passed

## Expected Behavior

Derive the requested interfaces from one owned contract. Expose only approved operations per audience and test that deletion is absent from discovery and blocked on direct invocation. Keep server authorization and negative contract tests. No tool registration or publication.

## Evidence Stage

Static scenario only. No live agent, hardware or deployment qualification.
