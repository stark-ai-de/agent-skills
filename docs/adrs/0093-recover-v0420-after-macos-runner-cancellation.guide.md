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
Variant: Guide
Canonical variant: Long
Supersedes: ADR-0078
Superseded by: None
Guide verified: 2026-12-28
Gist: Allow exact v0.42.0 origin validation evidence when only unassigned macOS jobs prevented success.

Variants: [Short](0093-recover-v0420-after-macos-runner-cancellation.short.md) · [Long, canonical](0093-recover-v0420-after-macos-runner-cancellation.long.md) · **Guide**

This guide is non-normative. [Long](0093-recover-v0420-after-macos-runner-cancellation.long.md) is authoritative.

## How to apply

Dispatch Publish Release with the original v0.42.0 merge SHA and dry run enabled.

## Verification

Confirm the dry run uses the recorded origin and successful replacement evidence before dispatching publication.

## Revisit

Remove the release-specific exception after successful publication.
