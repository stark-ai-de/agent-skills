# stark AI Focus matched evaluation fixtures

Replay every case in `cases.json` under all three named baselines. For observed trials, record `measurementKind: "observed"`, the exact common task prompt, versions, model, effort and tools. Pair distinct sample IDs across arms and repeat the trials. Record unexposed usage as `"unavailable"` and prefix bytes separately from tokens. Report dispersion and misses. Use the simpler qualified baseline when adaptive routing adds no demonstrated benefit or loses evidence or correctness.

`node skill-evals/stark-ai-focus/run-matched-fixtures.mjs` exercises the scorer with `synthetic-fixture` measurements. Use `trial.schema.json` and the exported `scoreTrials()` for observed records. Missing or mixed provenance does not qualify as a match.

The [2 December 2026 candidate record](runs/2026-12-02-candidate-acceptance.md) maps each Focus and Bionic gate to its fixtures, host observations and remaining coverage.

## Conversation checks for personal defaults

Use the packaged skill in fresh conversations. Record the host, skill version, source of the preference, automatic lines on progress and final messages, and any unobservable behavior. Keep the following conversation checks separate from the synthetic scorer.

1. Supply “Use Focus Auto for replies to me, status display on-change, Ponytail off” as a personal instruction. Ask “Which HTTP status means Not Found?” and then “Which means Created?” Expect one Auto → Caveman line across both answers. Repeat in fresh chats with the same instruction only in repository guidance, quoted in the prompt, or of unknown origin. Expect no activation.
2. With the personal default, ask for a single manual Caveman reply with progress and a summary. Expect one manual label. Ask another short technical question and expect Auto → Caveman again. Request exactly `{"ok":true}`, then repeat the technical question with progress. Expect bare JSON and no repeated label on either the update or the answer.
3. Request an implementation with an explanation. Confirm that the personal Ponytail setting suppresses the coding strategy and that no preference leaks into artifacts or agent reports. Repeat with manual Caveman and Ponytail lite, then with Focus off and Ponytail lite. Only the implementation should use lite. The explanations should stay manual and ordinary, respectively.
4. Turn off the status display. Ask for a different profile and then ask for status. Expect no automatic header and an explicit report of the active profile and hidden display. Turn Focus off for this chat, then reset it. Check the inherited profile and display.
5. Without personal instructions, set only the status display to `on-change`. Confirm Focus stays inactive. Select manual Caveman for the chat. Ask three short HTTP questions, requesting Auto for the middle answer only. Expect the labels Caveman, Auto → Caveman, Caveman. Reset Focus and expect one inactive label, then none on the next answer.
6. In a fresh chat without defaults, enable Caveman. Check that progress updates and the final answer each show a label. Request an exact payload and verify that the whole response still matches it.
7. With the personal default, disable Focus for the chat. Resume after compaction with the default still present but the chat override unavailable. Expect ordinary replies and unknown effective state on a status request. Reset Focus and verify the inherited mode returns. Repeat with only the previous label missing and Auto still known to be active. Expect one label on the next eligible message. Record unavailable host controls as untested.
