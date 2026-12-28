# ADR-0093: Recover v0.42.0 after macOS runner cancellation

ID: ADR-0093
Title: Recover v0.42.0 after macOS runner cancellation
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: repository
Category: quality-delivery
Tags: release, recovery, macos
Applies when: Recovering the unpublished v0.42.0 release from its recorded Release Please merge.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: ADR-0078
Superseded by: None
Guide verified: 2026-12-28
Gist: Allow exact v0.42.0 origin validation evidence when only unassigned macOS jobs prevented success.

Variants: **Short** · [Long, canonical](0093-recover-v0420-after-macos-runner-cancellation.long.md) · [Guide](0093-recover-v0420-after-macos-runner-cancellation.guide.md)

## Decision

For v0.42.0 only, protected recovery may qualify the original Release Please PR head and main merge using GitHub Actions job evidence from Validate runs 52288663414 and 52290670761. The evidence must match the exact repository, revisions, events and job sets. Required validation and release-subject construction must succeed. Only the recorded macOS jobs cancelled before runner assignment and the dependent skipped archive comparison are exempted. The replacement must pass hosted Validate on protected main, compare Linux and Windows archive identities, and reproduce every selected origin archive byte for byte. The reviewed diff may add the CI opt-in and its tests, the scoped verifier and its tests, the publisher evidence summary, and the decision records. All other ADR-0078 recovery conditions still apply.

## Context

The original Validate runs could not complete their macOS qualification.

## Consequences

This exception applies to one release. The protected replacement still requires a successful hosted run and identical archive bytes.
