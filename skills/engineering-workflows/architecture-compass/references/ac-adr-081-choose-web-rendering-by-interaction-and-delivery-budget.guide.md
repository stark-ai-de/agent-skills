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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Use static HTML, isolated interactions or an application shell according to the user journey.

Variants: [Short](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.short.md) · [Long, canonical](ac-adr-081-choose-web-rendering-by-interaction-and-delivery-budget.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The canonical Long decision controls.

### Trace the interaction before choosing a framework

| Surface                                 | Candidate                                                        | Proof to collect                                                                                              |
| --------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Public product page with one calculator | Prerender the content and load one island when needed            | Read the page before scripts run. Exercise the calculator with a keyboard and simulate a failed chunk.        |
| Embedded order lookup                   | Preact 11 with Vite and existing HTM templates where compatible  | Compare cold open and the first search in the target webview. Test back navigation, focus and teardown.       |
| Live workspace with shared filters      | Solid 2 and its matching router and Vite plugin under AC-ADR-080 | Replay a stream during filtering, navigate away and return. Check state consistency and subscription cleanup. |

Keep a working local Next.js application under AC-ADR-008 where applicable. A new marketing page can use its existing rendering facilities. A separate island framework needs its own justification.

For a proposed change, show the current and candidate measurements against the same budget. If the existing client passes and switching has no demonstrated value, record the retained option and the condition for reconsidering it.

### Sources

- [Preact 11 setup and build options](https://preactjs.com/guide/v11/getting-started/)
- [Solid renderer and compiler setup](https://docs.solidjs.com/getting-started/manual-setup/)
- [Astro islands architecture](https://docs.astro.build/en/concepts/islands/)
