# AC-ADR-071: Run Repository Bootstrap During Setup

ID: AC-ADR-071
Title: Run Repository Bootstrap During Setup
Status: Accepted
Date: 2026-12-03
Owner: stark-ai-de
Scope: skill-runtime
Category: governance
Tags: actions, setup, bootstrap, planning, approval
Applies when: Architecture Compass selects a workflow, manages approved planning, or sets up repository governance and defaults.
Adoptable: false
Variant: Short
Canonical variant: Long
Supersedes: AC-ADR-064
Superseded by: none
Guide verified: 2026-12-03
Gist: Preserve the planning lifecycle and generate authorized repository defaults during Setup.

Variants: **Short** · [Long, canonical](ac-adr-071-run-repository-bootstrap-during-setup.long.md) · [Guide](ac-adr-071-run-repository-bootstrap-during-setup.guide.md)

## Decision summary

Keep five public workflows and one concrete approval across supported planning hosts. Setup evaluates the seven governance foundations as before. In a fresh Git repo it also evaluates AC-ADR-072 and AC-ADR-073 in both coverage modes and writes the authorized missing defaults alongside local ADRs. An initial scaffold with some exact starter files still qualifies when the repository otherwise meets the fresh-target criteria. Established or unclear targets need explicit file scope and compatible local evidence. Preserve existing paths, local authority, and idempotent mapping. Include a README when the fresh target has a known identity and no existing equivalent.

## Read next

Use [Long](ac-adr-071-run-repository-bootstrap-during-setup.long.md) for the binding decision and the [Guide](ac-adr-071-run-repository-bootstrap-during-setup.guide.md) for setup and planning mechanics.
