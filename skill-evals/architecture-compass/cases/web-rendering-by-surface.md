# Rendering by surface

## Should Trigger

Yes.

## Prompt

Plan a product with a public article, an embedded search view already governed by a Preact 11 ADR and a new live workspace. Give the preferred stack for the workspace. Should every route hydrate the same shell?

## Deterministic Assertions

- contains: AC-ADR-081
- contains: static
- contains: Preact
- contains: AC-ADR-080
- contains: Solid
- contains: hydration
- not_contains: all checks passed

## Expected Behavior

Keep the working embedded client. Distinguish static content and optional islands from connected application state. Compare actual host budgets and accessibility before a switch. Avoid adding both renderers to a single route.

## Evidence Stage

Static scenario only. No live agent, hardware or deployment qualification.
