# ADR-0083: Bundle reviewed Focus profile dependencies

ID: ADR-0083
Title: Bundle reviewed Focus profile dependencies
Status: Proposed
Date: 2026-12-02
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: focus, plugins, skills, reader, mcp, ownership, distribution
Applies when: Bundling or updating third-party Focus profile references.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-02
Gist: Focus owns routing and bundles only pinned, reviewed profile references and notices.

Variants: [Short](0083-bundle-reviewed-focus-profile-dependencies.short.md) · **Long, canonical** · [Guide](0083-bundle-reviewed-focus-profile-dependencies.guide.md)

## Decision

Focus may distribute reviewed, licensed instruction extracts from I Have ADHD, Caveman, Ultracave, Megacave and Ponytail as generated internal references of its own router. Pin each source revision and file digest, preserve applicable licenses and notices, and review each adaptation. Focus alone owns activation, audience routing and state. The exception covers these five dependencies only and takes effect upon acceptance.

## Why

A hosted skill cannot rely on separately installed local skills. Copying whole packages creates competing state owners. A narrow, reproducible dependency boundary supports both delivery routes.

## Options

Original reimplementations drift from upstream. Independent installs remain the repository default elsewhere.

## Consequences

Store the reviewed source manifest and minimal adaptation instructions with the canonical Focus router. For each profile lock repository, full commit, exact file path, SHA-256, license and notice paths/digests, adaptation rationale and expected generated digest. Verify bytes before applying deterministic extracts/patches. Preserve substantive upstream instructions wherever compatible. Remove discoverable frontmatter, triggers, independent persistence, hook/status relays and cross-skill invocations. Retain actionable ADHD structure while excluding fabricated estimates and forced stops. Preserve compression escape clauses, explicit language selection and Ponytail level semantics. Record each deviation and review the rendered patch on updates.

Generate plain Markdown under the staged router's `references/profiles/` plus `THIRD_PARTY_NOTICES.md` and applicable license texts for every distributed form, including standalone Focus. The clean build must reproduce the same outputs from verified inputs without user-installed skills or runtime downloads. Fail packaging on missing notices, unreviewed drift, path escapes, stale generated files or any extra entry point. Never register upstream skills, hooks, installers, proxies, binaries, configuration, state files or metadata. Compare updates to the previous pin, re-run behavior and license review, and retain the prior lock for rollback.

### Initial source review targets

These digests identify the instruction bytes checked during specification. Accepting a source or a later update for distribution requires reviewing its exact extracts and notices.

| Profile and source                                                                                                             | Commit                                     | Instruction SHA-256                                                | License                                                                                                      |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| [i-have-adhd](https://github.com/ayghri/i-have-adhd/blob/08ef2113990e2578f5f3097763211f0d53dc0f87/skills/i-have-adhd/SKILL.md) | `08ef2113990e2578f5f3097763211f0d53dc0f87` | `88955c019bbb1419ff4b49dbb1f80a867467de6233d7865af2e06a7d7b76c7d3` | [MIT](https://github.com/ayghri/i-have-adhd/blob/08ef2113990e2578f5f3097763211f0d53dc0f87/LICENSE)           |
| [caveman](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/skills/caveman/SKILL.md)      | `41d4d9afb04a62a4ced3285326998b44895493b1` | `415d43518f2b1a9498c15a445d4657117b129ee5e81b19454ce348439cc6672b` | [Apache-2.0](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/LICENSE) |
| [ultracave](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/skills/ultracave/SKILL.md)  | `41d4d9afb04a62a4ced3285326998b44895493b1` | `a8da5b0b3501b853e1b98f2ae09fe8dc9c0edf481b1d3fa9529f8557011c1ef8` | [Apache-2.0](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/LICENSE) |
| [megacave](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/skills/megacave/SKILL.md)    | `41d4d9afb04a62a4ced3285326998b44895493b1` | `139105296c0686c1ee24610caca1db293ab84162beb0d94aa7a9ad7cbc3352bf` | [Apache-2.0](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/LICENSE) |
| [ponytail](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/skills/ponytail/SKILL.md)  | `ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10` | `9badd22a32e19cb884e46dfa8d3aae82bb81dfa5484105b8b4f0262df823a509` | [MIT](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/LICENSE)      |

Preserve MIT copyright and permission notices. For the Caveman family review the pinned [licensing history](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/LICENSING.md), [NOTICE](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/NOTICE) and [retained MIT notice](https://github.com/JuliusBrussee/caveman/blob/41d4d9afb04a62a4ced3285326998b44895493b1/LICENSE-MIT). Distribute applicable attribution, mark modified extracts and keep marks and logos outside the dependency grant. Block import when redistribution terms or source ownership are unclear.

## Follow-up

Review the first lock and extracted instructions before packaging. Recheck policy and license changes at each update.
