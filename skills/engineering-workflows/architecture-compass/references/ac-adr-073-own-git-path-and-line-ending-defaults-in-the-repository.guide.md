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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-03
Gist: Normalize new text predictably and keep local-only environment files untracked.

Variants: [Short](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.short.md) · [Long, canonical](ac-adr-073-own-git-path-and-line-ending-defaults-in-the-repository.long.md) · **Guide**

This Guide is non-normative. The canonical Long decision controls.

## Starter files

| Target           | Copy for a target without evidenced overrides                                 |
| ---------------- | ----------------------------------------------------------------------------- |
| `.gitattributes` | [Text normalization](../assets/repository-bootstrap/gitattributes)            |
| `.gitignore`     | [Private environment file patterns](../assets/repository-bootstrap/gitignore) |

Use these during the applicable [setup procedure](ac-adr-071-run-repository-bootstrap-during-setup.guide.md#setup-procedure). Check `git check-attr text eol -- README.md` and `git check-ignore -v -- .env .env.preview`. Check `.env.example` and each required generated path individually with `git check-ignore -q`. A return status of 1 means the path is not ignored, whereas a Git error is a blocker. Check tracked files separately where needed.

## Sources

- [Git attributes](https://git-scm.com/docs/gitattributes)
- [Git ignore](https://git-scm.com/docs/gitignore)
