# AC-ADR-073: Own Git Path and Line-Ending Defaults in the Repository

ID: AC-ADR-073
Title: Own Git Path and Line-Ending Defaults in the Repository
Status: Accepted
Date: 2026-12-03
Owner: stark-ai-de
Scope: target-repository
Category: repository-architecture
Tags: git, attributes, ignore-rules, bootstrap
Applies when: A Git repository establishes or reconciles text normalization and shared ignore rules.
Adoptable: true
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Normalize new text predictably and keep local-only environment files untracked.

Variants: **Short** · [Long, canonical](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.long.md) · [Guide](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.guide.md)

## Decision summary

Commit shared attributes and ignore rules as repository policy. Normalize new text to LF by default and ignore repo-local environment files while preserving versionable examples. Existing paths and Git state follow their current local policy.

## Read next

Use [Long](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.long.md) for the binding decision and the [Guide](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.guide.md) for starter files.
