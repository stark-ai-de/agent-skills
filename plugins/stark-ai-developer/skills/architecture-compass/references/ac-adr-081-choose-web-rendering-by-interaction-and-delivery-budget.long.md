# AC-ADR-081: Choose web rendering by interaction and delivery budget

ID: AC-ADR-081
Title: Choose web rendering by interaction and delivery budget
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: target-repository
Category: frontend
Tags: solid, preact, static-html, islands, hydration
Applies when: Choosing the rendering model for a page, embedded client or interactive application.
Adoptable: true
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Use static HTML, isolated interactions or an application shell according to the user journey.

Variants: [Short](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.short.md) · **Long, canonical** · [Guide](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.guide.md)

## Context

A product can contain a public page, a small embedded client and a stateful workspace. Shipping the same client bundle to all three can waste startup time. Splitting a connected workspace into many independent islands can duplicate state and event handling.

## Decision

Map each route or independently deployed surface to its required freshness, first useful content, interactions, shared state and host constraints. Apply local ADRs first and use AC-ADR-024 and AC-ADR-025 for accessibility and measurable budgets.

- For content available at build time, prefer static HTML and CSS. Use native browser behavior where sufficient. Add islands only for independent interactions. Choose request-time rendering when freshness, identity or initial content requires it, with explicit cache and data boundaries.
- For an embedded view, widget or mini app, retain a compatible Preact 11 setup or evaluate it against the delivered size and startup budget on the actual host. Reuse an existing renderer when it meets those constraints.
- For connected screens with frequent updates, shared navigation or long-lived client state, evaluate a single application shell. When the owner requests the preferred profile for a new or materially replanned application, start with Solid 2 under AC-ADR-080. Choose initial rendering separately from the UI library.

Assign each interactive subtree one owner. Document how it starts, receives serializable public data, handles failure and releases resources on navigation. Avoid loading two renderers into one route unless isolation and measured benefit justify the extra cost. Preserve keyboard access, focus and a usable loading or failure state.

Before switching, compare equivalent production builds on representative hosts. Record transferred script bytes, startup and hydration work, responsiveness during the critical interaction, compatibility and the rollback path. Defer a migration if evidence is missing. A profile selection alone grants no migration authority.

## Consequences

Content pages can stay small while connected screens retain coherent state. Each extra renderer or island introduces an integration and testing cost.
