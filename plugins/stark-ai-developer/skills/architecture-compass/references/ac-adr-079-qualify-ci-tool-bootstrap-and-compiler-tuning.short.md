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
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-27
Gist: Reduce tool setup and compiler work with verified binaries and bounded resource-aware settings.

Variants: **Short** · [Long, canonical](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.long.md) · [Guide](ac-adr-079-qualify-ci-tool-bootstrap-and-compiler-tuning.guide.md)

## Context

Building a fixed validator from source every run or artificially restricting compiler workers can consume the critical path. Faster bootstrap and compiler profiles can also reduce security or diagnostic fidelity if adopted without qualification.

## Decision summary

Prefer an official, version- and digest-pinned prebuilt validation tool over repeated compilation when its behavior and supply-chain policy are equivalent. Match compiler workers and test-only debug settings to measured runner capacity and retained diagnostic needs; preserve locked inputs, supported targets, production profiles and validation commands. Compare before/after correctness, timing, memory and trust.

## Consequences

A smaller setup/compile cost can improve the critical path without adding runners. Pinned binary trust, diagnostic compatibility and memory qualification add explicit responsibilities.
