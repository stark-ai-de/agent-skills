# AC-ADR-072: Own Shared Editing Defaults in the Repository

ID: AC-ADR-072
Title: Own Shared Editing Defaults in the Repository
Status: Accepted
Date: 2026-12-03
Owner: stark-ai-de
Scope: target-repository
Category: stack-tooling
Tags: editorconfig, vscode, formatting, bootstrap
Applies when: A repository establishes or reconciles shared text editing and workspace defaults.
Adoptable: true
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Use portable text rules and a minimal VS Code workspace configuration.

Variants: **Short** · [Long, canonical](ac-adr-072-own-shared-editing-defaults-in-the-repository.long.md) · [Guide](ac-adr-072-own-shared-editing-defaults-in-the-repository.guide.md)

## Decision summary

Use EditorConfig for shared text rules and checked-in VS Code workspace settings and recommendations for editor-specific behavior. Select stack-specific settings only from confirmed tooling. Preserve accepted and existing local defaults.

## Read next

Use [Long](ac-adr-072-own-shared-editing-defaults-in-the-repository.long.md) for the binding decision and the [Guide](ac-adr-072-own-shared-editing-defaults-in-the-repository.guide.md) for starter files.
