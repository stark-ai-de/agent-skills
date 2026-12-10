# ADR-0085: Share portable skill runtimes through deterministic projections

ID: ADR-0085
Title: Share portable skill runtimes through deterministic projections
Status: Proposed
Date: 2026-12-10
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: skills, projections, code-quality
Applies when: Sharing executable helpers across independently installable skills.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-10
Gist: Maintain shared helpers once and derive exact portable copies with drift verification.

Variants: [Short](0085-share-portable-skill-runtimes-through-deterministic-projections.short.md) · **Long, canonical** · [Guide](0085-share-portable-skill-runtimes-through-deterministic-projections.guide.md)

## Decision

Maintain shared runtime helpers once inside an owning canonical skill under `skills/`. Keep host-specific entrypoints and discovery policy in each consuming skill. Derive only the common or context-specific modules a consumer uses, with relative, self-contained runtime imports.

Declare source and destination groups in `scripts/lib/skill-runtime-projections.mjs`. Generate exact byte copies into consumers' `scripts/generated/` trees with deterministic source paths and SHA-256 provenance. Reject links and special files. Check mode reports missing, modified and unexpected generated files without writing; synchronization replaces derived files and removes obsolete generated files.

Synchronize runtimes before portable plugin projection and verify both in the existing projection gate. Preserve supported runtime versions, CLI contracts, backup custody and recovery behavior. Keep the shared quality scope, duplicate threshold and lint baseline unchanged: maintained common implementations remain scanned and tested, and distribution copies use the provider's existing generated-file classification. This decision introduces no exception to ADR-0084 and supersedes no accepted decision.

Require a complete owner inventory for artifact-excluded JavaScript under public skill scripts. Each such path belongs to exactly one declared projection; each canonical JavaScript owner remains inside the configured duplicate-scan roots and outside provider and consumer ignore patterns. Inspect all source and destination trees before writing any consumer. Reject undeclared outputs, ambiguous ownership and unsafe paths. Execute actual independently copied skill and plugin trees in the mandatory validation aggregate, including missing-runtime cases that must not fall back to repository files.

## Why

The memory curators share filesystem custody, bounded reads, backup verification and risk scanning. Image tools share PNG format definitions. Maintaining copies independently makes correctness fixes diverge; importing a sibling skill breaks standalone installation.

## Options

The maintainer requested a detailed comparison and delegated the implementation choice on 2026-12-10. The comparison retains deterministic copies because their measured cost is small and the alternatives change working installation or release contracts.

| Option                                               | Benefits                                                                                                                                                                                    | Costs and compatibility                                                                                                                                                                     | Disposition                                                               |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Canonical sources with checked distribution copies   | One implementation owner; existing Git, local-copy and marketplace installs; offline execution after installation; consumer-tree changes remain visible to update and release-impact checks | Additional paths and checkout bytes; ownership, drift and isolated execution must be verified                                                                                               | Retain and strengthen the evidence                                        |
| Materialize runtimes only in release/install staging | No tracked runtime copies; standard Node private imports can preserve canonical JavaScript bytes and produce self-contained packages                                                        | Direct Git skill installs do not run the required build; the current marketplace cannot consume a ZIP directly; new standalone archives and their publication/update path are required      | Defer until a complete replacement installation channel is qualified      |
| Repository symlinks                                  | One checked-out source and fewer repeated paths                                                                                                                                             | New Skills Git installs can dereference repository-contained links, but local installs, Windows and global updates retain documented differences; current repository packagers reject links | Do not replace a uniform installation contract with partial compatibility |
| Shared npm runtime package                           | Explicit reusable dependency and independent versioning                                                                                                                                     | Skill copying does not install dependencies; adds a registry/release contract or requires bundling the dependency back into artifacts                                                       | Revisit if the runtime becomes an independently consumed product          |

At reviewed commit `b8f213145888730ce7ab5e3695290b64d83bb6d2`, the 39 canonical modules contain 67,773 bytes. Their 74 skill copies contain 133,469 bytes and the 36 additional portable-plugin copies contain 65,955 bytes: 199,424 bytes of repeated runtime code in a checkout, plus 15,456 bytes of provenance. All 110 code paths reference the same 39 Git blob IDs as their owners; they do not add distinct runtime code objects. Every copied Codex and Cursor module is reachable from its consumer's maintained script graph. This is a distribution trade-off, not an observed runtime-performance problem.

Artifact-only generation remains a technically viable future design: repository `package.json#imports` can resolve canonical modules and artifact-local import maps can resolve bundled modules. It would also require alias-aware source-graph checks, explicit transitive release impact, a complete standalone catalog including Claude and Cursor, and update/install qualification. The existing [v0.38.0 release](https://github.com/stark-ai-de/agent-skills/releases/tag/v0.38.0) contains no individual skill ZIPs. [ADR-0077](0077-protect-multi-profile-release-subjects-and-publication.long.md) fixes the published asset set and [ADR-0078](0078-recover-unpublished-releases-with-tag-specific-subjects.long.md) preserves tag-specific recovery; adding standalone release assets is a contract migration rather than a file deletion.

The upstream [Skills CLI command contract](https://github.com/vercel-labs/skills/blob/v1.10.1/docs/commands.md) documents archive-download installation. Its [repository-symlink change](https://github.com/vercel-labs/skills/pull/2936), included in [v1.10.1](https://github.com/vercel-labs/skills/releases/tag/v1.10.1), records the local-source, Windows and update limitations. [Codex marketplace metadata](https://developers.openai.com/plugins/build/plugins#marketplace-metadata) distinguishes local, Git and npm sources; a Git URL is not a ZIP-install contract. These observations informed this choice; they are not execution proof for the rejected alternatives.

## Consequences

Generated bytes remain committed and reviewable. The projection gate detects divergence and incomplete ownership before release. Synthetic projection tests check generation, scope, preflight and drift detection. Separate portability tests execute actual copied memory/image skills and the portable plugin outside the repository, using synthetic inputs and no sibling skills or root dependencies. The existing behavior suites retain their broader recovery and race coverage. A maintainer changes the canonical source and synchronizes its consumers.

Generated distribution copies are excluded by the provider's existing `**/generated/**` rule. The zero-duplication result applies to maintained sources in that scan scope; physical copies remain in shipped skill and plugin trees.

The explicit projection map and provenance explain source ownership. The Claude directory name does not make its common filesystem and backup helpers Claude-specific. New runtime groups need corresponding portability and drift checks.

## Follow-up

Review this proposal together with the implementation and its zero-duplicate, portability and recovery evidence in PR #212. Acceptance remains a maintainer decision; accepted ADR texts and locks are unchanged.
