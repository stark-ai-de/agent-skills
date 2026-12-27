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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: An evidence-qualified Solid-first candidate profile, not a mandatory migration.

Variants: [Short](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.short.md) · [Long, canonical](ac-adr-080-offer-an-evidence-qualified-solid-first-web-application-profile.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

### 1. Candidate selection and package compatibility

When the target is a new web product and the owner asks for the preferred stack, explicitly emit the candidate below alongside mapped existing decisions. For skill/plugin repositories use AC-ADR-075; for established applications use the accepted local stack unless separately authorized. For a SPA choose a static Solid web artifact and a same-origin API. SSR/SSG/server rendering is optional and must be justified by product and platform requirements.

| Layer             | Preferred candidate and compatibility evidence to check                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI / build        | Solid 2 with `solid-js`, `@solidjs/web`, `@solidjs/router`, `@solidjs/vite-plugin` and its native compiler. Match Vite to the plugin and test runner together. For example, `@solidjs/vite-plugin@3.0.1` declares Vite `^8.0.0` or `^9.0.0` and Solid 2 peers. For Solid 2 Start mode use the documented Vite plugin `solid({start: true})` if needed. Do not install legacy `@solidjs/start` 2.2.5 by name alone: its peer contract targets Solid 1 and Router <2. |
| Design            | Tailwind CSS 4 and CSS-variable tokens, `@lucide/solid` for Solid 2 (verify peers; legacy `lucide-solid` targets Solid 1), native elements/headless primitives; use an existing repo-owned UI package only when present and owned.                                                                                                                                                                                                                                  |
| API               | Bun/Elysia, Eden Treaty typed client, TypeBox at the HTTP boundary and Zod for shared/env validation where already justified. Generate a reviewed OpenAPI contract and publish it only to authorized consumers. Validate runtime inputs, use structured logs, explicit error responses, health/readiness endpoints and server-owned authorization.                                                                                                                  |
| Persistence       | PostgreSQL, Drizzle ORM/Kit and reviewed migrations; synthetic seed data and isolated disposable Postgres tests.                                                                                                                                                                                                                                                                                                                                                    |
| Identity          | Better Auth with a DB adapter when required. Check the package peer graph before selecting any browser import. Use the compatibility check below.                                                                                                                                                                                                                                                                                                                   |
| Toolchain         | pnpm pinned with an actually compatible Node version; Bun runtime separated from tool runtime. pnpm workspaces / Turbo only for a multi-package graph with meaningful boundaries. TS 7 where tools qualify, otherwise the supported pinned compiler.                                                                                                                                                                                                                |
| Quality           | One `@servrox/code-quality` gate, including Ultracite/Oxc, Knip, jscpd and dependency-cruiser as supplied by the qualified package; native framework typecheck, unit, build, and boundaries where necessary. Use preview/doctor before setup; do not duplicate another full lint engine.                                                                                                                                                                            |
| Tests             | Vitest and compatible Solid DOM helpers, Playwright browser checks and isolated Postgres integration. Verify stable/testing-library peer and exports; official Solid 2 testing docs identify the `@next` line. If unavailable, use framework-native DOM mounting with Vitest/jsdom after verifying behavior.                                                                                                                                                        |
| Delivery          | Reproducible local Compose where appropriate, portable production container, Kubernetes or Vercel only by target decision; GitHub Actions with critical-path, cache, artifact and fixture measures from 076–079. Dagger only if it preserves equivalent validation and capacity.                                                                                                                                                                                    |
| Agent development | Concise repository AGENTS.md, project ADRs, official framework skills/docs, Context7 and project-local code navigation/diagnostics (CodeGraph, ast-grep, GrepAI only when useful and authorized). Do not require a tool, login or global install merely to select the profile.                                                                                                                                                                                      |

### 2. Verify authentication peers

Check the exact app workspace with strict peer validation enabled. As of 2026-12-28, `better-auth@1.7.32` declares an optional `solid-js` peer of `^1.0.0`. Omitting Solid is allowed. Installing `solid-js@2.0.6` alongside it fails a strict pnpm install even when the only import is `better-auth/client`. An import subpath changes the adapter code, while the package still declares the same peers.

Choose a compatible release or keep Better Auth in an isolated server workspace without the conflicting peer and consume a reviewed HTTP session contract from the browser. Confirm the resolved peer graph with a clean frozen install, and exercise login, logout and denied access. If that cannot be verified, defer the integration. Preserve strict peer checks and require owner approval and regression coverage for any narrow exception.

### 3. Fit, architecture and evidence

Use modular feature directories with explicitly owned public entrypoints, and no placeholder packages. Choose one server-side authentication boundary; ensure same-origin cookie/proxy behavior, validation of unauthorized access, and no bundled credentials. Require one coherent end-to-end user workflow, including empty/error/retry paths. Use the existing AC-ADR-059–062 testing outcomes and AC-ADR-049 risk/approval policy. Keep migrations and deployment separate from planning. Recheck peer ranges from the actual registry/lockfile and official version-specific docs before adoption; a dated observation above is not an ecosystem-wide qualification or version mandate.

### 4. Receipt

Document the selected local ADRs, rejected or not-applicable options, exact package/runtime versions and lock, real tests, deployment constraints, and remaining questions. Provide ready-to-use recommendations in the setup/plan output rather than merely referencing a catalog. Record uncertainty, fallback, and revisit trigger when compatibility is not established.

## Official sources

- [Solid manual setup](https://docs.solidjs.com/getting-started/manual-setup/)
- [Solid Start migration](https://docs.solidjs.com/migration/from-solid-start/)
- [Solid testing](https://docs.solidjs.com/guides/testing/)
- [Lucide package list](https://lucide.dev/packages/)
- [Better Auth 1.7.32 peer metadata](https://registry.npmjs.org/better-auth/1.7.32)
- [Solid Vite plugin 3.0.1 peer metadata](https://registry.npmjs.org/@solidjs%2fvite-plugin/3.0.1)
- [Better Auth client](https://better-auth.com/docs/concepts/client)
- [Elysia Eden](https://elysiajs.com/eden/overview)
- [Drizzle documentation](https://orm.drizzle.team/docs/overview)
- [Shared quality](https://github.com/servrox/code-quality#readme)
- [pnpm workspaces](https://pnpm.io/workspaces)
