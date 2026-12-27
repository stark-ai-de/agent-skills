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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: An evidence-qualified Solid-first candidate profile, not a mandatory migration.

Variants: [Short](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.short.md) · **Long, canonical** · [Guide](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.guide.md)

## Context

A concrete starting profile reduces repeated technology selection and integration work. Package compatibility is not guaranteed by a major version label, and a public provider recommendation cannot supersede a target repository’s accepted decisions.

## Decision

For a new or materially replanned web application whose owner requests a preferred stack, evaluate the following **candidate**, with target evidence, local ADR mapping and a qualified lockfile:

- Strict TypeScript/ESM; Solid 2 with its matching renderer, Router, Vite compiler integration and Tailwind 4; native/headless controls, a consistent icon set and repository-owned design tokens and components.
- Bun/Elysia with Eden Treaty, runtime boundary validation and OpenAPI; modular monolith with explicit feature ownership, typed public boundaries, centralized errors and structured logs. Keep server secrets and authorization server-side.
- PostgreSQL with Drizzle ORM/Kit, reviewed forward migrations and synthetic seeds; Better Auth database adapter with secure cookie sessions and server authorization when authentication is required. Prefer same-origin requests unless target evidence justifies another topology.
- Use pnpm with a pinned compatible Node tool runtime, workspaces and task orchestration only when the repository warrants them. Prefer Vitest and compatible DOM helpers, Playwright and disposable database integration tests. Apply the shared quality and CI contracts (AC-ADR-074, 076–079), not a duplicate lint gate.
- Prefer local reproducible development and a portable runtime container where relevant; choose Docker Compose, Kubernetes, approved deployment platforms and Dagger only where the requirements and measured CI/deployment effects justify them.

Retain local equivalent choices. Record candidate, selected, rejected or not-applicable status, package/runtime evidence, verified behavior, cost/security constraints and owner for each decision. Never apply the profile automatically, bypass a peer requirement, or imply production qualification. The existing public-skill repository profile (AC-ADR-075) remains separately applicable.

## Invariants

- Local accepted ADRs win; a repo-specific design or an explicit owner decision is needed before changing them.
- Use an independently verified compatibility matrix and lock. A package that does not publish compatible peers or APIs is not automatically admitted by this profile.
- No credential, infrastructure, deployment or spending authority follows from selecting the candidate. Keep the existing setup and public distribution boundaries.
- An absent or failed integration check is not a pass. Do not prescribe a private package as an installable public dependency.

## Failure handling

When a version, peer contract, deployment or acceptance requirement cannot be qualified, retain the compatible local option or defer selection. Record scope, owner and missing proof.

## Consequences

A predictable candidate accelerates planning without claiming all combinations work. Existing application choices and platform approvals remain intact; target-specific compatibility and qualification require evidence.
