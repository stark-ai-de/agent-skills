# stark AI Focus matched evaluation fixtures

Replay every case in `cases.json` under all three named baselines. For observed trials, record `measurementKind: "observed"`, the exact common task prompt, versions, model, effort and tools. Pair distinct sample IDs across arms and repeat the trials. Record unexposed usage as `"unavailable"` and prefix bytes separately from tokens. Report dispersion and misses. Use the simpler qualified baseline when adaptive routing adds no demonstrated benefit or loses evidence or correctness.

`node skill-evals/stark-ai-focus/run-matched-fixtures.mjs` exercises the scorer with `synthetic-fixture` measurements. Use `trial.schema.json` and the exported `scoreTrials()` for observed records. Missing or mixed provenance does not qualify as a match.

The [2 December 2026 candidate record](runs/2026-12-02-candidate-acceptance.md) maps each Focus and Bionic gate to its fixtures, host observations and remaining coverage.
