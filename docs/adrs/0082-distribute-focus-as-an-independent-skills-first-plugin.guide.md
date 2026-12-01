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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-01
Gist: An independent skills-first Focus plugin packages canonical productivity skills, with optional services owned separately.

Variants: [Short](0082-distribute-focus-as-an-independent-skills-first-plugin.short.md) · [Long, canonical](0082-distribute-focus-as-an-independent-skills-first-plugin.long.md) · **Guide**

This guide is non-normative. [Long](0082-distribute-focus-as-an-independent-skills-first-plugin.long.md) is the authoritative proposed decision.

## How to apply

- Keep the two initial canonical skill candidates under `incubator/skills/productivity/`; admit them explicitly before public packaging under `skills/productivity/`.
- Own Focus identity and membership in `plugins/stark-ai-focus.source.json`; generate the current root-manifest package from unchanged skill trees.
- Use reusable safe-copy and archive primitives, preserving existing Developer-specific generators, versions and release subjects.
- Keep conversation activation independent from local-agent installation and from account-wide preferences. Enabling one mode must not enable or disable the other.
- Evaluate a future MCP by its concrete capability and operating cost. If the base skills-only listing is already published, plan a distinct optional Tools companion under the current submission constraint.

## Verification

- Run the repository ADR validator and formatter for this proposed triplet and index.
- During implementation, apply FP-01 through FP-08 in the [Focus specification](../specs/focus-plugin-spec.md), including actual Chat and Work observations without shell calls.
- Compare every bundled canonical skill and metadata byte; verify exact membership, package provenance, reproducibility and unchanged existing-product outputs.
- Before publication, bind the reviewed source, exact ZIP digest, imported metadata, scans and actual installation observations to the chosen product version.
- Do not infer native qualification from a valid archive, cross-chat persistence from one conversation, or publication from a PR.

## Current references

- [Repository service and product ownership](../services.md).
- [OpenAI package guide](https://developers.openai.com/plugins/build/plugins).
- [OpenAI skills](https://learn.chatgpt.com/docs/build-skills).
- [OpenAI submission and migration rules](https://developers.openai.com/plugins/deploy/submission).
- [Bionic implementation plan](../specs/bionic-reading-implementation-plan.md).

## Revisit

Review a successor decision if the product moves to another repository, base and service identities are combined, or shared canonical/product ownership changes. Recheck mutable platform support before qualifying a new distribution. This guide's date records design/source inspection, not a live Focus plugin installation.
