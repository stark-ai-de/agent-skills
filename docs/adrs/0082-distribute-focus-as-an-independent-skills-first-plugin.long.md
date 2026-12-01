# ADR-0082: Distribute Focus as an independent skills-first plugin

ID: ADR-0082
Title: Distribute Focus as an independent skills-first plugin
Status: Proposed
Date: 2026-12-01
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: focus, plugins, skills, productivity, ownership, distribution
Applies when: Implementing or distributing the independent Focus plugin or an optional service companion.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: An independent skills-first Focus plugin packages canonical productivity skills, with optional services owned separately.

Variants: [Short](0082-distribute-focus-as-an-independent-skills-first-plugin.short.md) · **Long, canonical** · [Guide](0082-distribute-focus-as-an-independent-skills-first-plugin.guide.md)

## Decision

Distribute stark AI Focus as an independently identified skills-first plugin in this repository, built from its own product source manifest and unchanged canonical productivity skills. Keep the Bionic Reading runtime independently versioned and preserve existing Developer product identities, profile membership and release contracts. The initial Focus product requires neither an MCP service nor a local executor. After its skills-only publication, any useful MCP expansion is a separately reviewed optional companion product with service-orchestration instructions rather than duplicate base skills; do not assume the published identity can migrate in place. Canonical skills, generated distributions, optional service operation and publication evidence retain separate ownership.

## Why

The maintainer requested a separate plugin with a broader name and space for future presentation or task-support workflows, including inspiration from attention-friendly skills. A Bionic-only product name would unnecessarily couple the bundle to one feature. The initial focus-mode and Bionic workflows can use the host's skill mechanism without a publisher-operated server or a local toolchain.

Repository co-location provides shared review and canonical ownership while product and runtime releases remain independent. Existing Developer profiles serve a different workflow scope and retain their accepted identities and protected release subjects. The new Focus product follows its own current packaging contract rather than copying the older product's compatibility generator.

## Options

- Chosen: One independently identified skills-first Focus plugin from canonical productivity skills in this repository. Add only implemented and qualified members.
- Rejected: Publish a narrowly named Bionic plugin and rename the runtime or product whenever another workflow is added.
- Rejected: Fold personal presentation workflows into the existing Developer product or silently change its release-profile membership.
- Rejected: Deploy an empty MCP service because the plugin may become larger. Server operation needs a concrete useful capability and its own evidence.
- Deferred: A genuine MCP companion for deterministic selected-text operations, a reader UI or opt-in persistent preferences. Its scope and operational contract require a later reviewed feature.

## Consequences

- Good: ChatGPT conversational use has no mandatory shell, account connection or service dependency.
- Good: Canonical skills can remain independently installable in compatible agents; the Bionic runtime retains its narrow responsibility.
- Tradeoff: A future Tools companion has a separate identity and must avoid duplicate activation of the base skills.
- Risk: Installation could be mistaken for an always-on global preference. The implementation must report current-conversation scope and observe activation separately.
- Risk: Upstream publication formats and migration rules can change. Verify the selected contract before implementation/publication without rewriting accepted existing-product decisions speculatively.

## Follow-up

Implement the [Focus specification](../specs/focus-plugin-spec.md), retaining the child [Bionic specification](../specs/bionic-reading-spec.md) and [implementation plan](../specs/bionic-reading-implementation-plan.md). The working identity is stark AI Focus / stark-ai-focus; first publication still requires identity checks and separate authorization. Candidate admission, artifact validation, native ChatGPT observation, portal review and publication remain distinct.

This record is Proposed and excluded from the accepted-decision lock. If the competing next-ID record merges first, renumber both proposed Focus/Bionic records and references before merge. A firm requirement for one combined service-bearing identity before initial public submission requires an explicit reviewed revision and a real qualified capability in the initial ZIP; do not assume an existing skills-only draft converts in place.
