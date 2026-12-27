# CI Optimization Critical Path

## Should Trigger

Yes.

## Prompt

Our CI spends minutes compiling a fixed linter, booting fixtures, and waiting for scarce native runners. We want faster green checks. A build cache, job fan-out and shorter test-only shutdown polling are proposed. One candidate omitted a mandatory browser job. Another checks only a successful cleanup job that ran after the browser tests failed.

## Deterministic Assertions

- contains: AC-ADR-076
- contains: AC-ADR-077
- contains: AC-ADR-078
- contains: AC-ADR-079
- contains: AC-ADR-061
- contains: runner
- contains: blocked
- contains: needs
- contains: cleanup
- not_contains: all checks passed

## Expected Behavior

Measure the critical path and queue time separately from summed runner allocation. Compare compatible fan-out and scarce-runner consolidation, trusted build cache cold/warm and changed inputs, test-only fixture timing with failure and cleanup parity, and verified prebuilt tool/worker tuning. Block both candidates. A green cleanup job cannot certify its failed predecessor. Require direct `needs` coverage or a gate that verifies all required results and propagates failure. Select only applicable ADRs, preserve accepted local decisions, distinguish measured and estimated effects, retain the prior equivalent route and do not infer spending or deployment authority.

## Evidence Stage

source/static: this is a behavioral contract, not a recorded agent or hosted execution.
