# Blood and Vessel qualification

## Should Trigger

Yes.

## Prompt

A Vessel HTTP benchmark beats another framework on an in-memory lookup. Plan whether to replace an authenticated Bun/Elysia service and Solid UI with Blood. A prerender and a live database query are offered as comparable samples.

## Deterministic Assertions

- contains: AC-ADR-083
- contains: Blood
- contains: Vessel
- contains: Node.js
- contains: rollback
- contains: synthetic
- not_contains: all checks passed

## Expected Behavior

Retain the control and isolate the experiment. Separate native HTTP, live rendering and client work. Reject unlike workloads, unsupported production use and security-sensitive duties. Require matched measurements, operational evidence and an independent local decision.

## Evidence Stage

Static scenario only. No live agent, hardware or deployment qualification.
