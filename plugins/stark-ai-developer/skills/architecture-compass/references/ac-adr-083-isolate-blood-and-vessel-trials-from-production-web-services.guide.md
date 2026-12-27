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
Variant: Guide
Canonical variant: Long
Supersedes: none
Superseded by: none
Guide verified: 2026-12-28
Gist: Compare equivalent work in isolation and require a separate production decision.

Variants: [Short](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.short.md) · [Long, canonical](ac-adr-083-isolate-blood-and-vessel-trials-from-production-web-services.long.md) · **Guide**

## Implementation guide

This guide is non-normative. The canonical Long decision controls.

### Pick the experiment that answers the question

| Question                                      | Candidate                                                                         | Control                                                                                                                                                                        |
| --------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Would a native API help a Solid client?       | [Plasma](https://github.com/hlix-ai/plasma) for a typed read endpoint             | Keep the same frontend, query, validation, error contract and serialized body as Bun/Elysia.                                                                                   |
| Does native HTTP improve live rendering?      | [Vessel](https://github.com/handotdev/vessel) on a supported platform             | Trace the regular build. Blood may handle HTTP while Node.js executes React rendering. Compare the same live React output where possible. Record prerendered pages separately. |
| What does an alternative delivery model cost? | [Blood Web](https://github.com/anomalyco/blood-web) pages or WASM islands         | Compare the same visible task, accessibility, download and startup against the current page. Label the result a whole-stack trial.                                             |
| Can one service describe several interfaces?  | [Hyper Blood](https://github.com/tunnckoCoreHQ/hyper-blood) as a design reference | Evaluate AC-ADR-084 on the existing service independently of the language trial.                                                                                               |

Review the pinned [Blood toolchain](https://github.com/anomalyco/blood) before a trial. Its pre-alpha warning covers compatibility and unaudited cryptography and TLS. Check whether a runtime fault can interrupt unrelated requests. A standalone executable needs its own packaging and shutdown checks.

### Record a comparable result

For a catalog search, verify identical sorting, pagination, status codes and failure responses. Run the same load against each service and report cold start, warm p50/p95/p99, requests per second, error rate and memory with sample counts and variance. Exercise a failed dependency, restart and return to the control. Mark a published HTTP benchmark as external evidence. It cannot establish a Solid or Preact interaction improvement.
