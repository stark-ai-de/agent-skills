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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Normalize new text predictably and keep local-only environment files untracked.

Variants: [Short](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.short.md) · **Long, canonical** · [Guide](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.guide.md)

## Context

Inconsistent checkouts introduce line-ending churn. Ignore rules need to protect local environment data while retaining the paths contributors need.

## Decision

Use root `.gitattributes` to normalize new text. The starting rule is `* text=auto eol=lf`. Add binary, required CRLF, and other path-specific rules from verified repository needs. Align applicable text rules with EditorConfig.

Use root `.gitignore` for evidenced repository-local artifacts. The initial rules ignore `.env` and `.env.*` while retaining `.env.example`. Keep other evidenced public examples, fixtures, baseline configuration, manifests, lockfiles, editor defaults, and governance trackable. Verify effective rule order and scoped tool artifacts. Do not ignore a directory solely because some projects use that name for generated files.

Setup preserves existing policies and tracked content. It does not untrack files, stage changes, or normalize existing tracked content. Adding an ignore rule does not remove a tracked file or prove it contains no data.

## Consequences

Clean checkouts have predictable text rules and a shared local-file policy. It takes separately governed work to change existing tracked content or line endings.
