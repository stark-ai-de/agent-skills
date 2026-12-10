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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-10
Gist: Maintain shared helpers once and derive exact portable copies with drift verification.

Variants: [Short](0085-share-portable-skill-runtimes-through-deterministic-projections.short.md) · [Long, canonical](0085-share-portable-skill-runtimes-through-deterministic-projections.long.md) · **Guide**

This guide is non-normative. [Long](0085-share-portable-skill-runtimes-through-deterministic-projections.long.md) records the proposed decision for review with this change.

## How to apply

Edit the canonical source selected in `scripts/lib/skill-runtime-projections.mjs`. Memory backup/scanner helpers live in the Claude curator's `scripts/lib/shared/common/`; Claude/Cursor context helpers live in its `context/` sibling. Codex receives only common helpers. The animated-logo skill receives the PNG format module from draw.io's shared runtime source.

Run `pnpm run sync:agent-plugin` to synchronize both runtime copies and the portable plugin. For runtime-only work, use `pnpm run sync:skill-runtimes`; append `--check` for a read-only drift check. Do not edit derived runtime files or their provenance by hand.

## Verification

Run `pnpm run validate:projections`, plus the owning behavioral gates such as `pnpm run validate:memory-curators`, `pnpm run validate:drawio` and `pnpm run validate:animated-readme-logo`. Projection fixtures check deterministic copies, source changes, stale-file cleanup, file/directory transitions, regular path ancestors, ownership of artifact-excluded skill scripts and canonical source coverage. A later invalid input must fail before an earlier consumer changes.

The memory-curator command also runs actual copied-tree portability tests under Node. Each memory/image skill is copied alone outside the repository; the portable plugin is copied as its own package. Inventory, redacted scanning, exact backups and PNG inspection must succeed from an unrelated working directory without root dependencies. Removing a required Common, Context or PNG module must fail without a source-repository fallback. These tests do not replace archive qualification or native-client acceptance.

Run the existing shared quality commands on maintained sources. A generated runtime directory is a distribution projection of an independently checked canonical implementation; it is not a place to relocate unresolved duplicate implementations.

Report canonical-source findings and retained distribution copies separately. The evaluated architecture keeps the current Git skill and marketplace installation commands; do not advertise unpublished standalone archive URLs or assume an installer runs repository build steps. Long contains the alternative designs and release-contract consequences.

## Current references

- [Canonical projection map and synchronization](../../scripts/lib/skill-runtime-projections.mjs).
- [Projection drift fixtures](../../scripts/validation/skill-runtimes.test.mjs).
- [Isolated copied-tree runtime tests](../../scripts/validation/skill-runtime-portability.test.mjs).
- [ADR-0084: shared code-quality workflow](0084-standardize-the-shared-code-quality-workflow.long.md).

## Revisit

Revisit this proposal if consumers need runtime dependencies that cannot be distributed as exact self-contained copies. Preserve accepted decisions through the repository's successor-ADR process.
