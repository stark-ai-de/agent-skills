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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Use portable text rules and a minimal VS Code workspace configuration.

Variants: [Short](ac-adr-072-own-shared-editing-defaults-in-the-repository.short.md) · [Long, canonical](ac-adr-072-own-shared-editing-defaults-in-the-repository.long.md) · **Guide**

This Guide is non-normative. The canonical Long decision controls.

## Starter files

| Target                    | Copy for a target without evidenced overrides                                        |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `.editorconfig`           | [Portable text settings](../assets/repository-bootstrap/editorconfig)                |
| `.vscode/settings.json`   | [Minimal workspace settings](../assets/repository-bootstrap/vscode-settings.json)    |
| `.vscode/extensions.json` | [EditorConfig recommendation](../assets/repository-bootstrap/vscode-extensions.json) |

Use these during the applicable [setup procedure](ac-adr-071-run-repository-bootstrap-during-setup.guide.md#setup-procedure). For managed JavaScript or TypeScript, consult the [shared-quality Guide](ac-adr-069-require-shared-code-quality-with-explicit-toolchain-ownership.guide.md#editor-integration) when the maintainer authorizes formatter integration.

## Verify

Read the resulting files and parse both JSON files. Check that intentional Markdown trailing whitespace and literal Make recipe tabs are preserved. If the workspace is opened in VS Code, observe effective settings and recommendation separately.

## Sources

- [EditorConfig specification](https://spec.editorconfig.org/)
- [VS Code workspace settings](https://code.visualstudio.com/docs/configure/settings)
- [VS Code workspace extension recommendations](https://code.visualstudio.com/docs/configure/extensions/extension-marketplace#_workspace-recommended-extensions)
