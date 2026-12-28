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
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-28
Gist: Validate Linux and Windows by default and add macOS through an explicit dispatch input.

Variants: [Short](0092-run-macos-release-validation-on-demand.short.md) · [Long, canonical](0092-run-macos-release-validation-on-demand.long.md) · **Guide**

This guide is non-normative. [Long](0092-run-macos-release-validation-on-demand.long.md) is authoritative.

## How to apply

In GitHub Actions, choose **Validate**, select **Run workflow**, and enable **Run macOS archive identity and Jev hook portability checks**.

## Verification

Check both macOS jobs and the archive comparison before reporting validation on all three platforms.

## Revisit

Reassess the default if macOS becomes part of routine release qualification or runner availability changes materially.
