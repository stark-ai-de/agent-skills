# ADR-0092: Run macOS release validation on demand

ID: ADR-0092
Title: Run macOS release validation on demand
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: repository
Category: quality-delivery
Tags: ci, release, macos
Applies when: Running the Validate workflow for archive identity or Jev hook portability.
Adoptable: false
Variant: Long
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-28
Gist: Validate Linux and Windows by default and add macOS through an explicit dispatch input.

Variants: [Short](0092-run-macos-release-validation-on-demand.short.md) · **Long, canonical** · [Guide](0092-run-macos-release-validation-on-demand.guide.md)

## Decision

The Validate workflow runs archive identity and Jev hook portability on Linux and Windows for ordinary pull requests, pushes, and default manual dispatches. A manual dispatch with `include_macos: true` also runs both jobs on macOS 15. Archive comparison requires one report for each selected platform and verifies equality across the selected set. Protected publication still requires a successful hosted Validate push run for the exact release commit.

## Why

The [initial packaging rollout](0043-package-portable-agent-plugins-and-separate-client-adapters.long.md) added a Linux, macOS and Windows archive identity matrix. An unavailable macOS runner can leave both macOS jobs queued until GitHub cancels them, which prevents the full hosted run from succeeding even when the automatic Linux and Windows evidence and release archives are ready.

## Options

- Chosen: Run Linux and Windows by default with an explicit macOS opt-in.
- Rejected: Always schedule all three platforms, which ties routine validation to macOS runner capacity.

## Consequences

- Routine validation requires Linux and Windows archive identity and Jev hook portability.
- A maintainer can request the additional platform evidence for archive generation, toolchain or hook changes.
- A routine run supports byte identity claims for Linux and Windows. Three-platform claims require the opt-in run and its successful comparison.
