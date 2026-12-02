# stark AI Focus matched evaluation fixtures

Replay every case in `cases.json` under all three named baselines while holding the prompt, model, effort, tools, and versions fixed. Repeat samples and record each result with `trial.schema.json`; use `"unavailable"` for usage fields the host does not expose. Report dispersion and misses. Adaptive routing fails qualification if it loses material evidence or correctness; keep the simpler qualified baseline when routing adds no demonstrated benefit.

`node skill-evals/stark-ai-focus/run-matched-fixtures.mjs` exercises the matched-trial scorer with synthetic fixture measurements. Its output is explicitly labelled `synthetic-fixture`; it is not model, token, latency, or host qualification evidence. Feed real repeated trial records to the exported `scoreTrials()` for qualification reporting.
