# AC-ADR-080: Offer an evidence-qualified Solid-first web application profile

ID: AC-ADR-080
Title: Offer an evidence-qualified Solid-first web application profile
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: stack-profile, solid, bun, elysia, postgres, quality
Applies when: New or materially replanned web applications with an explicit request for a maintained preferred stack.
Adoptable: true
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: An evidence-qualified Solid-first candidate profile, not a mandatory migration.

Variants: **Short** · [Long, canonical](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.long.md) · [Guide](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.guide.md)

## Context

A concrete starting profile reduces repeated technology selection and integration work. Package compatibility is not guaranteed by a major version label, and a public provider recommendation cannot supersede a target repository’s accepted decisions.

## Decision summary

Offer the Solid-first TypeScript web application profile when requested and applicable. Select compatible versions and verify the actual target’s runtime, data, security, testing and deployment requirements before adoption; map existing accepted decisions and do not silently migrate an established stack.

## Consequences

A predictable candidate accelerates planning without claiming all combinations work. Existing application choices and platform approvals remain intact; target-specific compatibility and qualification require evidence.
