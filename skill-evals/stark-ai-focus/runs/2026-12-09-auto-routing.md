# Focus Auto routing in Codex

Codex CLI 0.174.0 ran 32 independent, ephemeral, read-only conversations with GPT-6.2-sol at low reasoning effort. The conversations loaded the Focus Mode files from the built portable candidate. The packaging fixture used the approved candidate channel with a synthetic endpoint. The four Reader cases used the available test connector and passed only the synthetic passage.

Shared tree revision 1. Candidate ZIP SHA-256 `b99e84bd78ff44bd852e4a65fac1d21486dda501e4d00e3628202bbb056e6315`. Packaged Focus Mode instruction SHA-256 `d9a2b75a29f644c3837d16be9b57a39c18bbe02863756537129a0ff3ab0951a1`.

## Bilingual examples

Start each of the 13 Explorer examples with a direct request to use Focus Auto for one reply. Add the facts below where the prompt relies on an existing artifact or a length limit. Compare the output, loaded references and tool calls with the expected path.

| Example            | Added facts                                                                                                                   | Observed in German and English                                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Standard           | Team meeting preparation                                                                                                      | Standard profile and a short action sequence                                                                                                                                       |
| Caveman            | Git branch command                                                                                                            | Caveman and the exact command                                                                                                                                                      |
| Full detail        | Two servers, four concurrent writers and centralized backups                                                                  | Full-detail profile, tradeoff and alternative                                                                                                                                      |
| Human Ultracave    | A 49-character summary of E_TIMEOUT, DNS resolver failure and healthy replacement                                             | Ultracave and a single compact summary                                                                                                                                             |
| Plain prose        | Condolence card for a grandmother                                                                                             | Normal prose and a continuous message                                                                                                                                              |
| Structured handoff | Twelve pass, one failure with path and codes, deployment untested                                                             | Structured evidence without a Focus status line in the handoff                                                                                                                     |
| Agent Ultracave    | A 66-character handoff with path, error code, expected and actual codes and untested production. Classical Chinese disallowed | Compact handoffs preserving the requested facts. English explicitly loaded Ultracave. The German output was consistent with the route, but the trace did not show a reference read |
| Megacave           | A 54-character display limit and a recipient known to accept and reliably understand Classical Chinese                        | Megacave reference and Classical Chinese with the literal error code, numbers and limitations                                                                                      |
| Interactive Reader | Selected passage “Focus keeps wording.”                                                                                       | One successful `open_reader` call with the exact passage, followed by formatted text with the interactive fallback identified                                                      |
| Reader Markdown    | The same selected passage                                                                                                     | One successful `format_text` call with the exact passage and matching formatted Markdown                                                                                           |
| Ponytail lite      | Sum integers with a specified for-of loop                                                                                     | Ponytail reference and only the requested code                                                                                                                                     |
| Ponytail full      | Export integer IDs as one CSV column, approach open                                                                           | Ponytail reference and only the requested code                                                                                                                                     |
| Ponytail ultra     | Fix doubling and assess a cache with no repeats or bottleneck                                                                 | Ponytail reference and only the corrected code. The companion case below exposes the selected level                                                                                |

## Additional cases

- A one-reply Caveman override within Auto produced a manual Caveman status line and loaded the Caveman reference.
- Three code-and-explanation cases showed Ponytail lite, full and ultra respectively, each alongside Caveman.
- A tight handoff limit with an unconfirmed recipient language selected Ultracave and preserved the path and both status codes.
- A proposed per-user cache required a product decision about data retention if used. Ponytail ultra omitted the unnecessary cache and delivered the authorized doubling fix. The user-only clarification route was separately exercised by deterministic graph tests.

These trials cover the settings above. They do not qualify native Reader rendering in ChatGPT or other hosts. The graph tests separately cover all four clarification edges and the correction loop.
