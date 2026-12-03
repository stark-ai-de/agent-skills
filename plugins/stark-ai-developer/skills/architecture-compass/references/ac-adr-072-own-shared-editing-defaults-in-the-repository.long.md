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
Variant: Long
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Use portable text rules and a minimal VS Code workspace configuration.

Variants: [Short](ac-adr-072-own-shared-editing-defaults-in-the-repository.short.md) · **Long, canonical** · [Guide](ac-adr-072-own-shared-editing-defaults-in-the-repository.guide.md)

## Context

A repository needs consistent text handling and a usable workspace after cloning. Team-wide editor behavior must follow the actual stack and formatter owner.

## Decision

Use a repository-root `.editorconfig` for portable text rules. The starting policy uses UTF-8, LF, final newlines and trailing-whitespace trimming for ordinary files. Preserve intentional Markdown and MDX whitespace and literal Make recipe tabs. Set indentation widths and additional overrides from actual local conventions.

Use `.vscode/settings.json` and `.vscode/extensions.json` for shared native workspace settings and recommendations. Start by showing whitespace changes in VS Code diffs and recommending the EditorConfig extension. Add stack-specific formatter bindings, save actions, tool paths or exclusions when confirmed repository tooling and the formatter owner require them. Keep editor rules aligned with the actual formatter and Git attributes. Setup creates only missing authorized files. Preserve existing settings and local decisions. Recommending an extension does not install it.

## Consequences

Developers share text defaults across editors and can review whitespace changes. Changes to tool ownership or existing configuration require local evidence and review.
