# ADR-0086: Release affected plugins through one protected pipeline

ID: ADR-0086
Title: Release affected plugins through one protected pipeline
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: quality-delivery
Tags: release, plugins, artifacts, matrix
Applies when: Selecting or publishing plugin artifacts in the catalog release.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: ADR-0076, ADR-0077
Superseded by: None
Guide verified: 2026-12-09
Gist: Build affected plugin groups in one protected release pipeline.

Variants: [Short](0086-release-affected-plugins-through-one-protected-pipeline.short.md) · [Long, canonical](0086-release-affected-plugins-through-one-protected-pipeline.long.md) · **Guide**

This guide is non-normative. [Long](0086-release-affected-plugins-through-one-protected-pipeline.long.md) is authoritative.

## How to apply

Keep selection in a read-only step and use the exact artifacts produced by Validate. Use the existing release descriptor, workflow and historical fixtures to verify the selected membership and artifact identity.

For revisions that contain the optional-plugin pipeline, publish an attestation for `release-subject.json` together with the selected ZIPs, including when neither optional product is selected. Verify that metadata against the annotated tag's exact source revision and the protected publisher before reading its optional membership or using a previous plugin baseline. The downloaded document's schema version does not decide whether proof is required.

Post-release verification uses the current trusted verifier captured before checking out the release tag. It authenticates the membership document before rebuilding optional subjects, then verifies each selected archive and records its published digest in the receipt. A missing selected archive or invalid membership proof blocks qualification. Historical tags without the optional pipeline retain their existing verification contract.

## Verification

Run the release-subject, post-release receipt and release-management checks. Their fixtures cover altered membership, schema downgrade, empty optional selection, publisher/source mismatch, historical tags and Focus/Ads receipt digests. Qualification of the protected hosted publication path remains required before using the optional release pipeline.

## Revisit

Revisit when a provider constraint or measurable support burden changes the chosen boundary.
