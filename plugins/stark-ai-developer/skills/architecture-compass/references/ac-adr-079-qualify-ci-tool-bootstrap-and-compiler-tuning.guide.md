# AC-ADR-079: Qualify CI tool bootstrap and compiler tuning

ID: AC-ADR-079
Title: Qualify CI tool bootstrap and compiler tuning
Status: Accepted
Date: 2026-12-27
Owner: stark-ai-de
Scope: target-repository
Category: quality-delivery
Tags: ci, toolchain, compiler, bootstrap, supply-chain, performance
Applies when: CI repeatedly compiles a fixed validation tool or underuses the allocated build runner.
Adoptable: true
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reduce tool setup and compiler work with verified binaries and bounded resource-aware settings.

Variants: [Short](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.short.md) · [Long, canonical](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The Long decision controls.

For a pinned validator such as actionlint, download its official platform-specific archive rather than installing Go and compiling on every job. Verify the pinned digest before extraction or execution; keep the existing adapter. Compare known-valid and known-invalid workflow fixtures, version output and job timing. If a reviewed prebuilt equivalent is unavailable, retain the pinned build.

For a Rust test lane on a four-vCPU runner, compare supported two- and four-worker configurations and a test-only line-tables debug profile against the established locked tests. Record compiler version, target, cold/warm compilation, memory and line-level diagnostic behavior. Avoid applying those settings to release builds without separate evidence. Use the AC-ADR-076 timing/cost ledger to decide whether larger runners actually reduce wait.

## Official sources

- [Cargo build jobs](https://doc.rust-lang.org/cargo/reference/config.html#buildjobs)
- [Cargo profiles and debug information](https://doc.rust-lang.org/cargo/reference/profiles.html#debug)
- [actionlint official releases](https://github.com/rhysd/actionlint/releases)
