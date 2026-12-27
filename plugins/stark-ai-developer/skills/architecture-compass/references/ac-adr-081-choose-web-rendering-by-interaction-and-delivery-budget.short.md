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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Use static HTML, isolated interactions or an application shell according to the user journey.

Variants: **Short** · [Long, canonical](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.long.md) · [Guide](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.guide.md)

## Decision summary

Start with the least client work that supports the journey. Consider static HTML and isolated islands for content, Preact 11 for constrained clients and the requested AC-ADR-080 Solid 2 profile for connected applications. Preserve accepted stacks and compare actual delivery and interaction costs before changing them.

## Consequences

Content pages can stay small while connected screens retain coherent state. Each extra renderer or island introduces an integration and testing cost.
