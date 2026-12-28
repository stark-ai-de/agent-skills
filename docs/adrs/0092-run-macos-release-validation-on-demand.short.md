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
Variant: Short
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-28
Gist: Validate Linux and Windows by default and add macOS through an explicit dispatch input.

Variants: **Short** · [Long, canonical](0092-run-macos-release-validation-on-demand.long.md) · [Guide](0092-run-macos-release-validation-on-demand.guide.md)

## Decision

The Validate workflow runs archive identity and Jev hook portability on Linux and Windows for ordinary pull requests, pushes, and default manual dispatches. A manual dispatch with `include_macos: true` also runs both jobs on macOS 15. Archive comparison requires one report for each selected platform and verifies equality across the selected set. Protected publication still requires a successful hosted Validate push run for the exact release commit.

## Context

An unavailable macOS runner can prevent routine hosted validation from completing.

## Consequences

Routine runs prove archive identity across Linux and Windows. An opt-in run is required to prove identity across all three platforms.
