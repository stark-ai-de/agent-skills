# AC-ADR-074: Run shared quality through the package and adoption skill

ID: AC-ADR-074
Title: Run shared quality through the package and adoption skill
Status: Accepted
Date: 2026-11-28
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: code-quality, oxc, knip, ci, compatibility
Applies when: Establishing, auditing, or changing quality enforcement for maintained JavaScript or TypeScript.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: AC-ADR-069
Superseded by: none
Guide verified: 2026-11-28
Gist: Use the adoption skill and shared executable quality policy with reproducible installations and repository-owned boundaries.

Variants: [Short](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.short.md) · [Long, canonical](ac-adr-074-run-shared-quality-through-the-package-and-adoption-skill.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

1. Inspect existing local ADRs, package manager, lockfile, CI commands, maintained JS/TS sources, and native checks. Map the provider decision to the local ADR. Preserve established language, runtime and compiler ownership. Treat local conflicts as implementation blockers for the affected boundary.
2. Load the bundled or already available [Code Quality skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality). When an individually installed Compass lacks it, add it project-locally through the host's approved installer in the authorized implementation scope. Use the skill for package bootstrap, repair, updates and coverage diagnostics.
3. Use the [package documentation](https://github.com/servrox/code-quality#readme) for the executable contract and [setup receipt](../assets/setup-report-template.md#shared-quality-implementation-handoff) for evidence. Record `"@servrox/code-quality": "latest"`, the locked reviewed npm release, compatible tools, actual checks, and blocking CI.
4. Preserve an existing baseline decision. Ask the owner to select zero findings or reviewed migration allowances when it is unset. Capture only measured eligible debt and keep verification failures blocking.

## Qualify compatibility and migrate existing debt

Before Oxc adoption, compare the original required checks with the proposed package and explicit repo extensions on representative inputs. Keep framework-specific checks in their matching source scopes. Prove real failing input, exclusions and fail-closed behavior before reporting enforcement. Record unsupported coverage as a blocker. A supported exception needs a bounded technical reason, an owner, and a revisit trigger.

### TypeScript, package, runtime and build ownership

TypeScript 7 is the primary supported stable compiler lane under `typescript` and `tsc`, instead of the former `@typescript/native-preview`/`tsgo` transition. Keep a TS6 alias only where a named integration still requires it. Record owner, exact command, affected files/packages, divergence fixtures and removal condition. Lint is not compiler proof.

Direct compiler checking requires diagnostic comparison. Compiler-API consumers, language-service plugins, transformers and embedded-language integrations retain the named compatibility lane until support is qualified. VS Code can use the current TypeScript 7 LSP or extension path and its documented fallback; Cursor and VS Code-compatible extensions require direct verification against the workspace compiler or LSP. Remove preview-only editor settings only after all claimed integrations work. Next.js and other frameworks need supported production-build and type-check proof in addition to `tsc`.

For verified pnpm 11 consumers, review `strictDepBuilds: true`, `blockExoticSubdeps: true`, `minimumReleaseAge: 1440`, `minimumReleaseAgeStrict: true`, `trustPolicy: no-downgrade` and narrow `allowBuilds` entries against the target's exact supported version. Keep exceptions package-specific and exercise both approved and unapproved lifecycle behavior in a clean frozen install.

Use the target's `packageManager`, workspace membership and one lockfile. In an adopted Bun runtime, `[install] auto = "disable"` prevents implicit installation; follow AC-ADR-058 and the local runtime evidence rather than changing application execution because lint dependencies use Node. Review exact supported pnpm lifecycle, trust and registry options. Add Turborepo only when its graph/cache value is demonstrated, and verify invalidation for source, toolchain, dependency, platform, configuration and environment inputs. Publication, destructive and security-sensitive tasks retain safe cache boundaries.

### Configure one policy owner

Use the package's shared presets and keep environment, file scopes and parser settings in the consumer. Set `typeAware: true` where supported and qualify the compiler companion against TypeScript source. Put React and Playwright under their matching scopes and document any compatibility exception.

## Decision lineage

- `adapts`: [ADR-0084](https://github.com/stark-ai-de/agent-skills/blob/main/docs/adrs/0084-standardize-the-shared-code-quality-workflow.long.md).

## Official sources

- [Shared npm package](https://github.com/servrox/code-quality#readme)
- [Code Quality adoption skill](https://github.com/stark-ai-de/agent-skills/tree/main/skills/engineering-workflows/code-quality)
