# Focus and Bionic candidate evidence, 2 December 2026

The [product checks][ci] and [repository validation][validate] passed at `851e4612f1b046896fea69dc86ebc42a8fcb62bd`. Both skills and the Bionic 0.1.0 package were internal candidates. Historical runs apply to their recorded clients and builds. [Focus gates][fp] · [Bionic gates][br]

## Review fixes verified locally

The repaired candidate uses Focus plugin and service 0.1.1 and immutable Reader 1.0.2. The package checks passed 98 Bionic tests, 44 MCP tests including Chromium, 16 archive/release tests and 12 routing tests. The packed CLI smoke runs in addition to the 98 test cases. The new browser fixture exercises the built Reader with the SDK bridge. It covers late opening replies after a source edit, copy fidelity, unavailable clipboard, keyboard edits during refresh and reuse of a matching formatted result.

Two independent Reader processes shared one disposable Valkey 9.1.2 store through an authenticated loopback TLS adapter. At a budget of two formatting calls, four simultaneous calls produced two successes and two HTTP 429 responses. Discovery and readiness still worked. Expiry restored capacity and a store failure returned HTTP 503. The test establishes shared counting and failure behavior. The operating threshold and hosted latency of the repaired service require measurements on its deployed build.

Reader 1.0.2 SHA-256 is `679394b610c6aeef46b95ec3fc4698b3de088caf591d24038142367da7e03d22`. The two earlier resources retained their original digests. Native Chat and Work observations, hosted service qualification and a protected rollback for these new bytes are open.

## Focus and Reader

| Gate  | Recorded evidence and outstanding scope                                                                                                                                                                                                                                           |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FP-01 | The fixture ZIP contained exactly two canonical skills. All packaged skill entries matched their source bytes. [Package test][zip]                                                                                                                                                |
| FP-02 | Root onboarding, one HTTPS connection, portable fields and the anonymous OpenAI auth extension passed separate assertions. Native validation of the candidate ZIP is open. [Package test][zip]                                                                                    |
| FP-03 | Codex returned exact `{"ok":true}` before invocation, answered `412 Precondition Failed` after activation and reported inactive/unknown state in a fresh conversation. Chat and Work sequences remain open. [Activation][activation]                                              |
| FP-04 | All arms preserved exact JSON, ordered instructions, reviewer findings and safety preconditions. Detailed explanations with citations and code remain unobserved. [Four tasks][presentation]                                                                                      |
| FP-05 | Original-view adjustments triggered zero calls in a controller fixture. Focus/Bionic composition, independent off and preservation across Reader use remain open on both ChatGPT surfaces. [Controller][controller] · [Browser][browser]                                          |
| FP-06 | Strict tool-input fixtures and one selected-passage browser retry passed. Native selection boundaries, conversation-only calls and remote/local handoff remain open. [Inputs][input] · [Retry][retry]                                                                             |
| FP-07 | Two fixture ZIPs matched byte for byte, and the source manifest matched the entries. Release ZIP provenance and Developer artifact comparison remain open. [Package test][zip]                                                                                                    |
| FP-08 | Internal sources, CI and historical deployments have records. Private installation, admission, portal verification/scan, review and publication need their own receipts. [CI][ci] · [Rollback][rollback]                                                                          |
| FP-09 | Both hosted tools returned `**Read**ing **hel**ps`. Local tests checked schemas and error/size handling. Protected-Markdown parity through both candidate tools remains open. [Rollback][rollback] · [Handlers][handler]                                                          |
| FP-10 | Chromium exercised Original, Reset and German retry with a draft. Controller fixtures covered notification order and stale replies. Native copy, source edit and disabled → Formatted → Reset remain open. [Browser][browser] · [Retry][retry] · [Controller][controller]         |
| FP-11 | Hostile Markdown produced no active script, image or unsafe link in a DOM fixture. Native accessibility, contrast/reflow and observations of network, storage and deployment logs remain open. [UI tests][ui]                                                                     |
| FP-12 | Two running and eight queued jobs were exercised locally. Hosted sequential p95 was 474/1,776 ms for 10/100 KiB, 20 samples each after the first call. Candidate protocol/SDK and hosted concurrent overload/recovery remain open. [Admission][admission] · [Latency][latency]    |
| FP-13 | The test project rolled back and promoted two identified deployments, checking both tools and two retained Reader resources. Exact candidate ZIP/service/formatter/UI binding remains open. [Drill][rollback]                                                                     |
| FP-14 | Separate package and hosted-tool checks passed. Opening Reader from the installed plugin under the same identity remains open on Chat and Work. [Package][zip] · [Tools][rollback]                                                                                                |
| FP-15 | Three project-local Codex conversations and six sequential handoff samples exercised selected routes. CI also checked router wording and synthetic fixtures. Native lifecycle coverage is detailed below. [Activation][activation] · [Handoffs][handoff] · [Router tests][router] |
| FP-16 | Five profiles reproduced from locked inputs. The build fixture rejected a modified dependency and checked the package inventory. [Router tests][router] · [Package test][zip]                                                                                                     |
| FP-17 | Actual model replies cover five task types and three arms. Exact-version, host-routed trials with stage-level usage remain open. [Presentation][presentation] · [Handoffs][handoff]                                                                                               |

**Native routing.** ChatGPT Chat and ChatGPT Work each need an installed-candidate sequence covering installation alone, activation, next turn, manual selection, one-reply override and expiry, off, reset, fresh chat and service outage. Codex CLI 0.172.0 demonstrated local discovery. Its handoff trial passed a generated child reply to a separate parent turn. Native delegation/sibling isolation, resume, compaction, restart, upgrade and removal remain open. Claude Code, OpenCode and Pi have no recorded Focus lifecycle run. Exercise quoted commands, ordinary Chinese-language requests, explicitly selected Megacave, and independent Ponytail and Bionic controls. [Codex activation][activation] · [Handoffs][handoff]

**Matched trials.** GPT-6.2-sol at low effort produced 24 single-turn replies on human, artifact, failure and safety cases, plus six two-turn child/parent samples. Each arm ran twice per task. The single-turn runs completed without tool calls, retries or clarifications. Compact repeated its internal instruction in both human replies. The handoff retained 12 passes, one failure, expected 429/received 503 and the unattempted deployment in every arm. Combined input ranged from 56,021–57,830 native, 57,840–57,864 compact and 61,716–61,717 adaptive. The handoff record retained the compact contract for this case. Single-turn profile sizes are bytes. Isolated injected tokens, separate child/parent usage and exact profile digests are unavailable in these reports. The reviewed scorer separately generated 33 synthetic rows, one per case and arm, to test matching and scoring. [Presentation][presentation] · [Handoffs][handoff]

## Bionic Reading

The Linux x64 records identify the Pi 1.7.0 renderer digest and revisions for Codex CLI 0.172.0, Claude Code 2.1.334 and OpenCode 2.4.2 prompt configuration. [Capability manifest][caps] · [Personal profiles][personal] · [Pi display][pi]

| Gate  | Recorded evidence and outstanding scope                                                                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BR-01 | A four-client CLI fixture selected only the named client, as detailed below. Conversational selection of the current host, a different target and an ambiguous request remain open. [CLI tests][cli]                                                                 |
| BR-02 | Project writes were rejected. Personal roots and project precedence were exercised on Linux/WSL. Cloud-to-desktop handoff and Windows-native targeting remain open. [CLI][cli] · [Personal profiles][personal]                                                       |
| BR-03 | Golden and grapheme fixtures preserved visible text, combining marks, emoji and flags. [Core tests][core]                                                                                                                                                            |
| BR-04 | Protected Markdown/technical boundaries and repeated formatting passed core fixtures. [Core tests][core]                                                                                                                                                             |
| BR-05 | Every tested streaming prefix was byte-identical. At 2 KiB warm mixed-Markdown p95 was 13.658 ms and redraw p95 was 13.251 ms on the recorded Node 24 lane. [Core tests][core] · [Benchmark][pi]                                                                     |
| BR-06 | Pi displayed emphasis while the request, three stored assistant messages and exported HTML retained the original passage. Other OS and machine-output paths remain unobserved. [Pi display][pi]                                                                      |
| BR-07 | Pi toggled off/on and resumed an 80-column session in a fresh 40-column PTY. Live resize, simultaneous live blocks and coexistence with another transformer remain open. [Pi display][pi]                                                                            |
| BR-08 | Pi upgraded synthetic 0.0.9 → 0.1.0, preserved ratio 0.7 and the unrelated pin, and returned `unchanged` on repeat. Prompt-host migration across distinct releases remains open. [Pi upgrade][upgrade]                                                               |
| BR-09 | Fresh Codex, Claude and OpenCode processes loaded then omitted the owned guidance after removal. Fixtures covered prior styles and fallback. Generated output under conflicting instructions remains open. [Personal profiles][personal] · [Prompt adapters][prompt] |
| BR-10 | Interrupted Pi setup blocked further writes with exit 4. Claude setup/update/uninstall reported prior state or recovery across 7/6/7 injected file failures. [Recovery][recovery] · [Installer][installer]                                                           |
| BR-11 | Without Pi, removal returned exit 5 and retained the package residue and unrelated pin. Cleanup completed once Pi returned. Prompt-host removal was observed in fresh profiles. [Pi upgrade][upgrade] · [Personal profiles][personal]                                |
| BR-12 | Tests checked prompt wording. Native prompt-host probes captured delivered instructions or effective config. Generated Bionic responses remain unobserved on all three prompt hosts. [Prompt adapters][prompt] · [Personal profiles][personal]                       |
| BR-13 | A clean tarball installation imported the public formatter and ran the CLI. Pi installed the local-registry fixture. Standalone Bionic skill discovery and an admitted release install remain open. [Pack test][pack] · [Pi upgrade][upgrade]                        |
| BR-14 | A synthetic component tag, commit, version and artifact digest were checked. Package-only catalog and existing release-subject comparisons remain open. [Release fixture at reviewed revision][release]                                                              |
| BR-15 | Setup reported `artifact=pass`, `effectiveConfig=unknown`, `hostLoad=not-run`, `observedOutput=not-run`. Other cases produced conflict and partial receipts. [CLI][cli] · [Recovery][recovery]                                                                       |

**Explicit-target fixture.** On Node 24.18.0, four version-only executables were on PATH in an isolated CLI test. Bare setup returned exit 3, `target-required`, with zero probes or writes. Explicit Claude setup returned exit 0, `configured`, invoked only `claude --version` and changed three files under the selected root. Uninstall returned `removed`. The sibling profile marker stayed byte-identical.

**Prompt-fidelity probes.** On each prompt host, enable Bionic and confirm visible emphasis in ordinary prose. Request the exact sentence `Reading helps.`, exact JSON `{"text":"Reading helps."}`, a fixture tool call with that same argument object, and a file containing the sentence followed by one LF. Compare raw replies, captured arguments and file bytes. Record the client, model, loaded prompt revision and mismatches. The earlier exact-JSON Focus trial used an inactive profile. [Activation][activation]

[fp]: ../../../docs/specs/focus-plugin-spec.md#10-acceptance-and-user-verification
[br]: ../../../docs/specs/bionic-reading-spec.md
[ci]: https://github.com/stark-ai-de/agent-skills/actions/runs/46880309225/job/143457272773
[validate]: https://github.com/stark-ai-de/agent-skills/actions/runs/46880309485/job/143457478103
[zip]: ../../../scripts/validation/test-focus-plugin.mjs
[router]: ../router.test.mjs
[activation]: 2026-12-02-codex-activation.md
[handoff]: 2026-12-02-codex-handoff.md
[presentation]: 2026-12-02-matched-presentation.md
[browser]: 2026-12-02-reader-browser.md
[retry]: 2026-12-02-reader-retry.md
[latency]: 2026-12-02-hosted-latency.md
[rollback]: 2026-12-02-rollback.md
[input]: ../../../packages/focus-mcp/test/contracts.test.ts
[handler]: ../../../packages/focus-mcp/test/tools.test.ts
[ui]: ../../../packages/focus-mcp/test/reader-ui.test.ts
[controller]: ../../../packages/focus-mcp/test/reader-state.test.ts
[admission]: ../../../packages/focus-mcp/test/admission.test.ts
[caps]: ../../../packages/bionic-reading/compatibility.json
[personal]: ../../bionic-reading/runs/2026-12-02-personal-profiles.md
[pi]: ../../bionic-reading/runs/2026-12-02-pi-render-budget.md
[upgrade]: ../../bionic-reading/runs/2026-12-02-pi-package-upgrade.md
[recovery]: ../../bionic-reading/runs/2026-12-02-interrupted-setup.md
[cli]: ../../../packages/bionic-reading/test/cli.test.ts
[installer]: ../../../packages/bionic-reading/test/install.test.ts
[prompt]: ../../../packages/bionic-reading/test/prompt-hosts.test.ts
[core]: ../../../packages/bionic-reading/test/core.test.mjs
[pack]: ../../../packages/bionic-reading/scripts/test-pack.mjs
[release]: https://github.com/stark-ai-de/agent-skills/blob/851e4612f1b046896fea69dc86ebc42a8fcb62bd/scripts/validation/test-focus-release-preparation.mjs
