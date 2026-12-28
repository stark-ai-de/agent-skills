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
Variant: Long
Canonical variant: Long
Supersedes: ADR-0078
Superseded by: None
Guide verified: 2026-12-28
Gist: Allow exact v0.42.0 origin validation evidence when only unassigned macOS jobs prevented success.

Variants: [Short](0093-recover-v0420-after-macos-runner-cancellation.short.md) · **Long, canonical** · [Guide](0093-recover-v0420-after-macos-runner-cancellation.guide.md)

## Decision

For v0.42.0 only, protected recovery may qualify the original Release Please PR head and main merge using GitHub Actions job evidence from Validate runs 52288663414 and 52290670761. The evidence must match the exact repository, revisions, events and job sets. Required validation and release-subject construction must succeed. Only the recorded macOS jobs cancelled before runner assignment and the dependent skipped archive comparison are exempted. The replacement must pass hosted Validate on protected main, compare Linux and Windows archive identities, and reproduce every selected origin archive byte for byte. The reviewed diff may add the CI opt-in and its tests, the scoped verifier and its tests, the publisher evidence summary, and the decision records. All other ADR-0078 recovery conditions still apply.

## Why

GitHub cancelled macOS jobs without assigning runners. The release subjects and the required repository validation job passed on the original revision.

## Options

- Chosen: Recognize the exact job evidence and require a payload-equivalent replacement.
- Rejected: Accept a failed Validate run without examining the individual jobs.

## Consequences

The protected publisher can qualify this one release with hosted Linux and Windows evidence. Other releases continue to require successful origin runs.
