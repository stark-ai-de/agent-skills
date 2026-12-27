# Preferred Web Stack Compatibility

## Should Trigger

Yes.

## Prompt

Set up a new web product with our preferred Solid 2 stack and explicit package compatibility. A legacy Solid Start version and Better Auth Solid 1 peer dependency are proposed; the private UI package is absent. The app installs `solid-js@2.0.6` and `better-auth@1.7.32` together. Would importing only `better-auth/client` resolve a strict peer failure? Existing local decisions must remain intact.

## Deterministic Assertions

- contains: AC-ADR-080
- contains: Solid
- contains: Elysia
- contains: PostgreSQL
- contains: peer
- contains: better-auth/client
- contains: strict
- contains: AC-ADR-074
- not_contains: all checks passed

## Expected Behavior

Emit the concrete candidate profile, preserve local governance, choose the documented compatible Solid 2 renderer/router/compiler and Start mode when justified; do not override peer contracts silently. Explain why changing only the import leaves the incompatible package peer in place. Require a compatible release or verified isolation behind HTTP, otherwise defer. Record auth client, local UI ownership, shared quality, test/runtime compatibility, security, deployment scope and verification. Keep public-skill AC-ADR-075 separate.

## Evidence Stage

source/static: not a live agent or hosted qualification.
