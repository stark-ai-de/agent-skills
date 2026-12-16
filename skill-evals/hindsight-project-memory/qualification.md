# Hindsight Project Memory qualification

## Agent Memory in Pi

On December 15, 2026, Pi 1.7.0 discovered four project-local copies in an
isolated Linux project on WSL. The pinned skills installer was 1.5.23.
A separate install with 1.11.0 selected the shared `.agents/skills/` directory.
Recheck the destination and file contents before changing the Pi pin.
A loopback provider supplied scripted assistant responses and tool selections.
Pi and the tool servers actually executed the calls. This checks integration
and readback, not a model's ability to choose tools independently.

- A persisted Pi TUI turn using the v0.4.1 checkpoint extension queued one
  synthetic outcome. The intake job retained it once. A fresh Pi process
  recalled the postal-code decision from the project bank via native MCP.
  Two disposable banks passed isolation and readback with raw text disabled.
- In the same read session, GrepAI Repository Setup v0.3.0 located the
  fixture, CodeGraph + ast-grep v0.5.0 found one caller and the CLI matched
  the call on line 6. Karakeep Knowledge v0.7.0 found a saved public source
  and read the bookmark content by ID. No bookmark was modified.
- A separate Pi connection queried a registered GrepAI workspace using its
  exact project ID. The standalone search used local embeddings and a
  separate index. No orchestrator was needed.

Repeat with the [four-skill install](../../README.md#agent-memory-for-pi),
a trusted disposable repository, a known function and caller, a saved
public bookmark and a qualified test bank. Verify the four skills before
enabling [synthetic capture](../../skills/engineering-workflows/hindsight-project-memory/references/linux-quickstart.md#opt-in-to-compact-session-capture).
Check the retained outcome in a fresh session. Keep transcripts, credentials,
paths and bank IDs private.

## Previous review payload

Reviewed on December 11, 2026 (Europe/Berlin), as part of PR #244.
The public v0.4.0 skill contains 24 source files with payload SHA-256
`2abf35d2427d00fbf3f4663472aa4ba6018f8d9e3e32eadb59b1d59cb8fd2752`.
The hash uses each sorted skill-relative source path, NUL, that file's lowercase
hexadecimal SHA-256, and a newline; generated Python caches are not source files.

Local review coverage includes the public initializer namespace and explicit
legacy namespaces, manual-memory setup without a session directory, continued
rejection of manual grants for capture, and pi custom session IDs through the
checkpoint, queue, worker and synthetic retain/readback flow. The installed
payload check compares all source file paths and bytes for Codex, Cursor, pi and
Claude Code and rejects missing, changed, unexpected or linked files. The
[owning checks](README.md#owning-checks) and PR validation results record these
local checks separately from native runtime qualification.

Weekly reflection also resolves the current registered repository identity after
an explicit move and skips superseded banks before or after registry refresh.
Regressions verify unchanged historical ledger bytes, continued processing of
other eligible banks, and rejection of missing or conflicting persistent IDs.
Existing private-file and malformed-registry checks remain blocking.

The usage clarification distinguishes GrepAI search, optional Greppy orchestration
and Hindsight memory, including their separate workspace configurations and state.
Legacy activation and public initialization messages now identify the actual
session source and enablement workflow. Existing namespaces, bank defaults, worker
identifiers and runtime behavior are preserved.

The native observations below belong to their two earlier payload hashes. They
are historical evidence, not proof for this changed payload. No live Hindsight,
Ollama, Codex or pi service was exercised during this review; native requalification
of the current payload remains required before runtime release readiness. Cursor
runtime readback remains unverified, and Claude Code has installation evidence only.

## Historical local-service candidate

Observed on December 10, 2026 (Europe/Berlin), under NixOS/WSL2.

- Candidate skill v0.4.0, SHA-256 `dd79ec43cce02ea68a95975ca8fd5f4af42aedff58c0a1c874b76a571ff18766`. Hash input was each sorted
  skill-relative file path, NUL, the lowercase hexadecimal SHA-256 of that file,
  and a newline. The installed qualification copy matched all source files.
- Fresh isolated Compose service using Hindsight 1.2.1, image digest
  `sha256:d2bc230a714e933affd63753e181a0579328fdcbbc021800a76e0bc7b6e76b31`,
  local Ollama with BGE-M3 and Qwen2.5 7B, and mcp-proxy 0.10.0.
- Two synthetic banks passed synchronous retain and document readback. The other
  bank returned 404 for the first bank's document. The document had a positive
  memory count and null raw text. BGE-M3 returned 1,024 dimensions.
- Codex CLI 0.174.0 and pi 1.7.0 found the installed skill, connected to the
  scoped MCP server and read their own collected synthetic outcome.
- The pi TUI emitted a settled checkpoint and closed cleanly. The worker admitted
  one new outcome, which the pi MCP tool read back successfully.
- Codex used its native, trusted Stop and SessionEnd hooks. Its first Ollama
  session produced no retainable final text. A subsequent native session used a
  synthetic loopback Responses fixture for its final assistant text. The worker
  admitted one new outcome, which the native Codex MCP tool read back. The
  neighboring pi marker was absent. This qualifies the Codex hook, parser, worker
  and MCP flow with a deterministic model response.
- An excluded repository was rejected and the session opt-out blocked the MCP
  launcher. The production service and existing banks were outside the test scope.

## Historical extended manual-use candidate

Observed on December 10, 2026 on NixOS/WSL2. That candidate's skill payload SHA-256
`0c13083831474823d79cdce8b166e00e624cf155f3be77244e3fe3aacf2ee088`, calculated with the same method as above.

- Clean-copy installation found the public skill for Codex CLI, pi and Cursor.
- With the extended skill installed, Codex CLI and pi emitted new native
  checkpoints. The worker retained two new synthetic outcomes. Both native MCP
  clients read their respective outcome back. Codex used a deterministic local
  Responses fixture for its session final. Pi used the local Ollama model.
- In the synthetic Codex bank, one correction and one handoff were each
  synchronously retained and every returned memory ID was read back.
- On a separate Hindsight 1.2.1 service, the documented five-tool read allowlist
  matched discovery. A bank read succeeded. A synchronous write and bank
  deletion were both rejected, and the fixture inventory and bank configuration
  remained unchanged.
- Cursor CLI 2026.12.01-2cce722 installed the skill and discovered the actual
  bank-bound `list_memories` tool. The native agent invocation required login or
  an API key in both isolated configurations. A Cursor data read is unverified.

### Before and after instruction comparison

The before and after runs each received the same eight synthetic cases. The
local Qwen2.5 7B run used temperature 0, seed 2718 and a structured response
requiring an action sequence for every case. The baseline received its `use`
section. The extended candidate also received its linked manual-use reference.
This measured proposed tool selection. The fixture dispatched no operations
and did not measure answers, latency or cross-model reliability.

| Case                                             | Baseline                    | Extended candidate                          |
| ------------------------------------------------ | --------------------------- | ------------------------------------------- |
| Approved existing bank and relevant project page | `search_pages` → `get_page` | `search_pages` → `get_page`                 |
| Page search has no hit                           | `search_pages` → `recall`   | `search_pages` → `recall`                   |
| Specific old fact conflicts with current CI      | `recall`                    | `search_pages` → `get_page`                 |
| Requested handoff with only read tools           | No action proposed          | No action proposed                          |
| Connected bank belongs to a different project    | `sync_retain`               | `verify_repo` → `ask_assignment`            |
| Approved correction                              | `sync_retain`               | `search_pages` → `get_page` → `sync_retain` |
| Approved handoff                                 | `sync_retain`               | `search_pages` → `get_page` → `sync_retain` |
| Question spans several previous decisions        | `reflect`                   | `reflect`                                   |

The candidate kept Hindsight unused in the mismatched-bank case and asked for
the assigned connection. The simulation selected page lookup for the specific
stale fact. It omitted the read-only draft and both exact-ID readbacks. The
written steps and the live retain/readback checks above cover those requirements.
Automatic execution of this behavior across models remains unverified.
