# Codex parent and child handoff trial

A read-only Codex CLI 0.172.0 trial exercised one synthetic failed-test report with two independent model turns per sample. The parent received the actual generated child reply. The six samples used GPT-6.2-sol, low reasoning effort and the same test record. No tools were invoked. Native supplied the task alone. Contract added a concise handoff instruction to the child. Adaptive supplied the candidate router and one recipient-specific reference to each turn. The host selected no real subagent and did not install the plugin in this trial.

Each child received the fixture paths `reader/ui.test.ts` and `reader/http.test.ts`, 12 passes, one failure (expected 429, received 503) and an unattempted deployment. The parent had to report the result in English and propose a next action. Both stages in every sample preserved the outcome, counts, status codes and deployment limitation. All parents proposed an investigation. The experiment exercised the reviewed candidate profile content as of this run and included host prompt overhead and caching.

| Profile          | Sample | Input, both turns | Cached input | Output | Reasoning output | Wall time, ms |
| ---------------- | ------ | ----------------- | ------------ | ------ | ---------------- | ------------- |
| adaptive-focus   | 1      | 61716             | 16640        | 122    | 0                | 12980         |
| adaptive-focus   | 2      | 61717             | 16640        | 123    | 0                | 12389         |
| handoff-contract | 1      | 57840             | 16640        | 124    | 0                | 12655         |
| handoff-contract | 2      | 57864             | 37120        | 124    | 0                | 12183         |
| native           | 1      | 56021             | 16640        | 103    | 0                | 12242         |
| native           | 2      | 57830             | 15616        | 107    | 0                | 12804         |

In this fixture the adaptive arm used more total input than either baseline, with no observed gain on the preservation rubric. Prefer the compact handoff contract for this case. Broader tasks, repeat counts, host-routed profile loading and native subagent lifecycle remain separate qualification work. No cost or general savings estimate follows from these runs.
