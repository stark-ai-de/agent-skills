# Pi synchronous render-budget evidence — 2026-12-02

Status: implementation and bounded native-host evidence for the Pi-only size fallback. This is not publication evidence or a cross-platform support claim.

## Environment and method

- Runtime: Node.js `v24.21.0`, ICU `78.3`, `linux-x64` through NixOS WSL.
- Storage: package code, runtime dependencies and fixtures were copied into `/tmp/bionic-pi-bench-formatter-20261202a`, a Linux-native temporary directory. The parent-owned `/tmp/stark-focus-build.5bmia6yi/repo` was not used.
- Harness: `packages/bionic-reading/scripts/bench-pi.mjs`.
- Inputs: normal prose and mixed Markdown at 0.25, 0.5, 1, 2, 5 and 10 KiB measured as UTF-8 bytes.
- Samples per input: 10 fresh Node processes for cold first calls, 30 warmed final renders, 30 repeated redraw/width-change-equivalent calls and 100 streaming pass-through calls.
- Budget applied to the already-loaded synchronous callback: median below 10 ms and p95 below 25 ms. Cold-process results are reported separately because module/parser startup occurs before Pi invokes a loaded extension callback.

## Measurements

All values are milliseconds. `cold`, `warm` and `redraw` show median / p95. Streaming p95 was at most 0.003 ms for every row and every streaming result was byte-identical.

| Input          |  KiB |              Cold |             Warm |          Redraw |
| -------------- | ---: | ----------------: | ---------------: | --------------: |
| Prose          | 0.25 |   14.191 / 16.189 |    1.657 / 5.813 |   0.973 / 2.276 |
| Prose          |  0.5 |   21.225 / 40.066 |    2.379 / 3.605 |   1.805 / 3.032 |
| Prose          |    1 |   24.603 / 54.590 |    3.054 / 5.095 |  4.475 / 15.796 |
| Prose          |    2 |   34.531 / 59.366 |   7.188 / 10.505 |  7.285 / 13.442 |
| Prose          |    5 |  74.226 / 109.656 |  15.173 / 22.780 | 13.883 / 19.831 |
| Prose          |   10 |  93.002 / 218.769 | 36.412 / 222.351 | 34.769 / 58.628 |
| Mixed Markdown | 0.25 |   24.699 / 45.160 |    2.067 / 5.067 |   1.249 / 2.326 |
| Mixed Markdown |  0.5 |   18.549 / 23.334 |    1.600 / 2.155 |   1.978 / 5.205 |
| Mixed Markdown |    1 |   26.586 / 31.899 |    3.103 / 6.506 |   3.389 / 7.888 |
| Mixed Markdown |    2 |   43.131 / 52.755 |   7.299 / 13.658 |  9.528 / 13.251 |
| Mixed Markdown |    5 | 100.884 / 187.300 |  27.587 / 53.225 | 24.500 / 45.215 |
| Mixed Markdown |   10 | 146.709 / 213.498 |  38.355 / 58.178 | 33.850 / 42.081 |

## Decision and limits

The Pi adapter cutoff is 2 KiB. It is the largest tested size at which both prose and mixed-Markdown warmed renders and repeated redraws met the callback budget. The next tested size, 5 KiB, failed for mixed Markdown. Completed Pi assistant Markdown above 2 KiB passes through unchanged; streaming input always passes through unchanged. The public formatter and parent Reader remain capped at 256 KiB.

A display cache was not added: repeated 2 KiB redraws already met the budget, so retaining session content would add lifecycle and privacy cost without an established need. The implementation uses a linear forward source-edit pass and no timeout assumption.

## Bounded Pi native observation

The exact reviewed host package `@earendil-works/pi-coding-agent@1.7.0` was installed only in the same disposable Linux-native directory. `pi --version` returned `1.7.0`. The candidate was built from repository baseline `f56938c37838ce9c95dcc6e7581c59c775bfef26` plus the current uncommitted Bionic package changes; built `dist/pi.js` SHA-256 was `4d3f8f2eeb2df0d2b620ed8cf3991c22bb1eeb4d1530b1350d6a2a4f5c5ab980`.

With `PI_CODING_AGENT_DIR=/tmp/bionic-pi-profile-formatter-20261202`, `PI_OFFLINE=1`, `--no-extensions`, explicit `--extension ./dist/pi.js`, `--offline` and `--list-models`, Pi exited successfully after reporting that the disposable profile had no configured models. A second run used a localhost-only deterministic OpenAI-compatible endpoint, a disposable session directory and no tools. The actual 80-column Pi TUI rendered `Reading helps us focus.` with ANSI bold spans corresponding to `Read`, `hel` and `foc`. `/bionic off` made the next deterministic response plain; `/bionic on` made the next response emphasized again without writing the preference.

The same session was resumed in a fresh 40-column PTY. Restored assistant messages were re-rendered with the same bold prefixes and wrapped to the narrower terminal, including the message created while the prior process's session toggle was off; this confirms the toggle did not persist. The captured localhost request included earlier assistant messages only as the original `Reading helps us focus.`. The JSONL session stored three assistant messages with that exact original text and no inserted `**` delimiters. Pi's HTML export embedded four original-text occurrences and zero `**Read**ing` occurrences. Thus the observed display transformation did not rewrite model context, stored messages or exported transcript data.

The bounded native-qualified cell is Pi `1.7.0` on NixOS WSL/Linux x64 with the disposable profile and candidate digest above. It does not qualify Windows-native, macOS, other Pi versions, personal-profile package installation, an npm release, arbitrary themes or clipboard-selected terminal glyph behavior. The host ran on the available Node.js `v26.13.1`; the synchronous size benchmark separately used the required Node.js `v24.21.0` development lane. Publication and broader support remain unclaimed.
