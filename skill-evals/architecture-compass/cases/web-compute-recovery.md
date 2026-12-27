# Browser compute recovery

## Should Trigger

Yes.

## Prompt

Plan a large local ranking view shared by Solid and Preact on Vite. A fast GPU kernel is the only measurement. The GPU disappears mid-filter on one device and a newer request cancels the old job. Can we enable next-use-gpu everywhere?

## Deterministic Assertions

- contains: AC-ADR-082
- contains: WebGPU
- contains: WASM
- contains: worker
- contains: fallback
- contains: next-use-gpu
- not_contains: all checks passed

## Expected Behavior

Require parity and end-to-end timing including transfer and readback. Account for device loss, detached input and stale results. Keep a verified fallback. Distinguish vgpu or TypeGPU use from experimental Vite compilation and avoid a universal GPU path.

## Evidence Stage

Static scenario only. No live agent, hardware or deployment qualification.
