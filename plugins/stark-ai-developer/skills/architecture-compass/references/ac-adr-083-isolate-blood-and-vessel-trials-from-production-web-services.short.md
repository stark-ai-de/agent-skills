# AC-ADR-083: Isolate Blood and Vessel trials from production web services

ID: AC-ADR-083
Title: Isolate Blood and Vessel trials from production web services
Status: Accepted
Date: 2026-12-28
Owner: stark-ai-de
Scope: target-repository
Category: runtime-platform
Tags: blood, vessel, native, benchmarks, rollback
Applies when: Evaluating Blood frameworks or native HTTP paths for an existing web workload.
Adoptable: true
Variant: Short
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Compare equivalent work in isolation and require a separate production decision.

Variants: **Short** · [Long, canonical](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.long.md) · [Guide](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.guide.md)

## Decision summary

Keep the supported service in production. Evaluate Blood and Vessel only in isolated, reversible trials, separating HTTP, rendering and browser work. Require security, compatibility, failure recovery and matched end-to-end evidence plus a separate local decision before promotion.

## Consequences

Teams can test native runtimes without tying UI choice or production reliability to a prototype. Controlled comparisons may cost more than an upstream benchmark and can justify keeping the existing service.
