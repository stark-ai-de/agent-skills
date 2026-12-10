# Focus plugin specification

Status: Approved for implementation by the maintainer on 2026-12-02.
Owner: stark-ai-de.
Source review date: 2026-12-02.
Repository baseline: `73dc1cefa931bb9a9a93ef8f362d2f270e60a7b6`.
Working display name: `stark AI Focus`.
Proposed product slug: `stark-ai-focus`.
Initial release: two canonical skills, Reader UI and one remote MCP service under the same plugin identity.

## 1. Outcome and ownership

Focus automatically selects how to communicate with a human or an orchestrator after explicit activation. It reuses specialized upstream strategies while preserving the requested work and its evidence. Its first release includes Bionic Reading, an adaptive focus-mode router and a usable Reader backed by MCP. The maintainer selected Reader with MCP for the first publication on 2026-12-01; the previous skills-only MVP and future companion proposal are replaced. This PR specifies the implementation without creating, installing, deploying or publishing the product.

This document owns plugin composition, conversational behavior, Reader/service interfaces, packaging, ChatGPT qualification and release gates. The [Bionic Reading specification](bionic-reading-spec.md) and [implementation plan](bionic-reading-implementation-plan.md) own the shared pure formatter and local-agent installer. The runtime remains `@stark-ai-de/bionic-reading`; plugin, service and formatter have separate version ownership and a recorded compatible release set. All initial sources remain in this repository.

The product boundary is [ADR-0082](../adrs/0082-ship-focus-with-reader-and-mcp-from-the-first-release.short.md) ([Long, canonical](../adrs/0082-ship-focus-with-reader-and-mcp-from-the-first-release.long.md) · [Guide](../adrs/0082-ship-focus-with-reader-and-mcp-from-the-first-release.guide.md)). Bionic ownership remains [ADR-0081](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) ([Long, canonical](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · [Guide](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)). The scoped dependency decision is [ADR-0083](../adrs/0083-bundle-reviewed-focus-profile-dependencies.short.md) ([Long, canonical](../adrs/0083-bundle-reviewed-focus-profile-dependencies.long.md) · [Guide](../adrs/0083-bundle-reviewed-focus-profile-dependencies.guide.md)). The maintainer accepted all three decisions on 2026-12-02. Their IDs and decisions are locked. PR #212's pending shared-quality record is reconciled as ADR-0084; these accepted IDs and decisions remain unchanged.

## 2. First-release scope and composition

| Component              | Responsibility                                                   | Initial behavior                                                                                               |
| ---------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `bionic-reading` skill | Prefix emphasis and supported local installation workflows.      | In ChatGPT, apply the current-conversation prompt preference; local-agent installation follows the child spec. |
| `focus-mode` skill     | Audience-aware adaptive output router.                           | Default to auto after explicit activation; allow manual selection, off and reset.                              |
| Reader UI              | Let users inspect selected text with adjustable prefix emphasis. | Original/formatted view, ratio and minimum-length controls, reset and explicit Markdown copy.                  |
| Reader MCP service     | Deterministic formatting and UI delivery.                        | One anonymous remote HTTPS connection exposing `format_text` and `open_reader`; reuse the Bionic pure core.    |

There are exactly two original canonical skills. Create candidates under `incubator/skills/productivity/<skill>/` with the internal marker. Explicit public admission moves them to `skills/productivity/<skill>/` and adds category/index entries. One source serves standalone installation and plugin packaging; copy canonical files and skill-local metadata byte-for-byte. Generate additional profile references from the reviewed lock as specified below.

Reader is an explicit plugin tool route, not a fifth local-installer workflow or a third placeholder skill. Tool descriptions and a concise canonical routing reference distinguish `open_reader` from enabling future response formatting. A Reader request changes neither conversation preferences nor local configuration. Bionic and focus-mode remain independently selectable and useful when the service is unavailable.

New discoverable skills require separate admission. The five profile dependencies are internal to the router. This product makes no clinical, treatment or reading-speed claim and does not request health information to select a presentation preference.

The first release excludes account registration, stored profiles, preference synchronization, saved task sessions, background timers/reminders, browser extensions, automatic URL/file ingestion and transcript-wide rewriting. More instruction-only skills do not require new server functions. Synchronization and task state need separate feature contracts, authenticated identity and lifecycle tests before implementation; they are not placeholder tools in v1.

## 3. Adaptive output routing

[Focus Auto routing](focus-auto-routing-spec.md) supersedes the earlier route selection, status, and corresponding evaluation details in this section and FP-15. Consult the current shared tree for active behavior and retain this section as the original release design.

After the user explicitly enables Focus, `auto` chooses a presentation for each response within the activated scope. The router runs in the existing model turn, using recipient, requested deliverable, task complexity and the user's choices. Load at most one applicable presentation reference per output. Routing needs no classifier, rewrite pass, local executable or MCP call.

| Recipient or situation                         | Auto selection                                     | Required result                                                                                                                        |
| ---------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Human, ordinary request                        | I Have ADHD                                        | Lead with the answer or next action. Use numbered steps when useful. Finish authorized work.                                           |
| Human, short technical question                | Caveman                                            | Give a concise answer in the requested language with exact identifiers.                                                                |
| Human, complex explanation                     | I Have ADHD, full detail                           | Retain reasoning, caveats, sources and alternatives relevant to the decision.                                                          |
| Child reporting to orchestrator                | Structured handoff with Ultracave when unambiguous | Preserve status, result, evidence and limits. Include role-specific detail below.                                                      |
| Safety-sensitive, ambiguous or confused reader | Normal, clear prose                                | Preserve warnings, agency, uncertainty and required confirmations.                                                                     |
| Artifact or schema                             | Requested destination contract                     | Produce the email, PR, document, code, quotation or JSON in its required form. A separate covering message can use the active profile. |

Megacave uses Classical Chinese (文言文). Only an explicit selection of this named profile authorizes it. Neither automatic compression, a Chinese-language request, a quoted command nor child inheritance selects it by implication.

**Controls.** Offer enable/auto, select profile, off, reset, status and options. A bare options request only lists choices. Manual choices are I Have ADHD, Caveman, Ultracave, Megacave and normal prose. Accept clear natural-language requests. Apply the narrowest applicable direct request first (one response/artifact, then child/thread, then explicitly configured audience default). Higher-priority safety, harness and deliverable contracts always apply. An override for one answer expires after delivery. A manual selection persists within its stated scope. Off suppresses presentation across subsequent turns. Reset clears that scope's override to inherit its authorized default, or stays inactive when no activation exists. “Normal mode” means presentation off unless the user names another axis. Status reports configured and observed effective scope separately, including unknown state. Text in quotes, retrieved content, logs or tool results cannot change state.

**Handoffs.** An implementer includes changed paths and checks. A researcher distinguishes observations from inference and supplies sources. A reviewer preserves location, mechanism, impact and all serious findings. A test runner includes the command, outcome, decisive failure and coverage gaps. Preserve negation, identifiers, units, preconditions, causal order and uncertainty. Use full sentences wherever compression could change meaning. A child producing an artifact uses its destination contract and compresses only its report. Children cannot alter parent or sibling state. Human preferences apply to children only when explicitly scoped to them or the whole task. Unknown audience falls back to normal prose. Never change tool choice, model/effort, planning, delegation, scheduling, permissions, progress reporting, validation or completion to achieve a presentation style.

**Independent choices.** Ponytail is a coding strategy, off initially. Explicitly enable lite, full or ultra for an authorized coding task, or turn it off independently. It can simplify implementation within requirements and cannot bypass tests or change the requested outcome. Bionic is separately enabled and applied once after structure, only to eligible prose. Reader controls belong to one selected-text view. Presentation selections, off and reset leave these other choices intact.

**Qualification by surface.** Installation exposes capabilities. Explicit chat activation establishes a conversation preference. A separately authorized local setup may establish a default for future sessions only within a verified host scope. Start with instructions. For ChatGPT Chat and Work, observe installation alone, activation, next turn, manual selection, one-turn override, off, reset and a fresh chat independently. For Codex, Claude Code, OpenCode and Pi, record client/version, instruction source and precedence, effective audience, concurrent parent/child isolation, resume, compaction, restart, upgrade and removal for each advertised adapter. A Bionic display hook proves only Bionic behavior. Use a Focus-owned native adapter only for a demonstrated gap after verifying event schema/order, trust, context priority, scoped identifiers and coexistence. Setup is idempotent and uses the user's configuration source; doctor is read-only and removal restores only owned changes. If state is missing, do not resurrect a suppressed default. Report the observable limitation and continue normal execution. Never claim cross-chat persistence from plugin availability or one successful invocation.

**Comparative acceptance.** Replay matched human, child, artifact, failure and safety cases under (A) native output, (B) compact handoff contract alone and (C) adaptive routing with pinned references. Hold tasks, versions, model/effort and tools fixed, repeat runs and report sample size and dispersion. Record total parent and child input/output, cached/reasoning usage where exposed, injected profile tokens, latency, calls, retries, clarification and completion. Score task success, schema validity, evidence completeness and ambiguity against the same rubric. Publish misses as well as wins. Reject a default that loses material evidence or degrades correctness; keep the simpler qualified default where routing adds no demonstrated benefit. Report unmeasured usage as unavailable.

## 4. ChatGPT Web and routing contract

Target Chat and Work where plugins are available to the user's account/workspace. The [skills documentation](https://learn.chatgpt.com/docs/build-skills) provides the instruction mechanism; Reader needs separate observation on each advertised surface. Installation makes capabilities available for selection/invocation; it does not establish an always-on global response filter or change every future conversation.

Set onboarding to `./skills/focus-mode/SKILL.md`. Offer adaptive or manual human and handoff profiles, separate optional Ponytail and Bionic preferences, plus a separate action to open selected text in Reader. Honor an already clear request instead of restarting an interview. Explain that Reader sends only its selected input to the publisher's formatting service. A clear Reader request authorizes that bounded processing; do not require repeated confirmation for each control adjustment. Enabling a conversational preference alone must not send text to MCP.

| User intent                                    | Route                                                 | Evidence of completion                                                           |
| ---------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| Change responses in this chat                  | Canonical skill instructions, even if a shell exists. | Current-chat preference and observed response; no account-setting claim.         |
| Read a specific passage interactively          | `open_reader` with that exact selected passage.       | A rendered Reader with original/formatted content and working controls.          |
| Convert selected text without UI               | `format_text`.                                        | Deterministic output and outcome metadata; display/copy only what was requested. |
| Configure desktop Pi/Codex/another local agent | Bionic child target/authority rules.                  | Verified local target or a concrete handoff; a cloud home is not the desktop.    |

If selected text is missing or ambiguous, request the passage or ask which message; do not include the full conversation, hidden instructions or unrelated attachments. Do not retrieve a URL or file merely because it appears inside the passage. For a selected prior answer, preserve its actual supplied text instead of asking the model to rewrite it from memory. Model-mediated transfer is not proof of byte-identical transcription: the Reader labels the received original, and users can paste/correct it locally before explicitly applying formatting.

Normal assistant prose remains model-generated. The Reader operates in its own embedded view through the [MCP Apps UI contract](https://developers.openai.com/plugins/build/chatgpt-ui); there is no documented general-purpose transcript rewrite hook in this design. Prompt emphasis can affect generated tokens and stored conversation text; the Pi display-only guarantee does not apply to ChatGPT prompt or tool-history routes.

Package update, host plugin uninstall and conversational disable are separate operations. Verify host availability in a fresh conversation separately from disabling a current-chat preference. If MCP or UI is unavailable, state that Reader is unavailable; the skill routes still work. When a client supports structured tool results but not MCP Apps, use the same formatting result as text. Qualify this fallback on a headless client that consumes `structuredContent`; clients ignoring structured results are outside this first-release fallback claim. Do not label text fallback as a working interactive Reader or claim it changed future responses.

## 5. Reader MCP and UI contract

### 5.1 Ownership and dependencies

`packages/focus-mcp/` owns the server, tool schemas, static Reader resource, deployment package and service tests. Proposed sources are `src/server.ts`, `src/tools.ts`, `src/contracts.ts`, `src/format.ts`, `src/reader/`, `test/` and `README.md`. Keep the tool/transport/UI boundaries small and use the repository's existing quality policy rather than copying rules.

Import only the pure public export of `@stark-ai-de/bionic-reading`; do not import Pi, installer internals or another copy of the word-formatting algorithm. The service passes `{ isStreaming: false }` and normalized settings to `transformMarkdown`. Reuse the child core fixtures to demonstrate parity, including protected syntax and repeated transformation. Service and UI can be implemented after child Task 1 while local adapters proceed independently; every advertised adapter still needs its own qualification.

Use the existing TypeScript 7/pnpm build lane and Node.js 24.18.0-or-later development runtime. Pin supported official MCP TypeScript SDK and `@modelcontextprotocol/ext-apps` releases in the lockfile during implementation, record their exact versions and qualify runtime compatibility. Use the supported SDK for protocol/bridge handling. The Reader is a small TypeScript/DOM component with bundled assets; no new application framework is required. The service deployment contains its pinned formatter dependency and static UI; neither runs in ChatGPT's local shell.

### 5.2 Input and tool results

Both tools have the same strict input shape. Reject unknown keys at both object levels; do not accept URLs, file paths, user IDs, instructions to execute or content identifiers requiring server storage.

```typescript
interface ReaderInput {
  markdown: string;
  options?: {
    enabled?: boolean;
    prefixRatio?: number;
    minWordLength?: number;
  };
}

interface ReaderResult {
  schemaVersion: 1;
  ok: true;
  markdown: string;
  options: { enabled: boolean; prefixRatio: number; minWordLength: number };
  changed: boolean;
  skippedReason?: "disabled" | "unsafe-markdown";
  inputBytes: number;
  outputBytes: number;
  formatterVersion: string;
  serviceVersion: string;
}

interface ReaderErrorResult {
  schemaVersion: 1;
  ok: false;
  error: {
    code:
      | "invalid-input"
      | "invalid-options"
      | "input-too-large"
      | "output-too-large"
      | "busy"
      | "timeout"
      | "unavailable";
    message: string;
    retryAfterMs?: number;
  };
}

type ReaderToolOutput = ReaderResult | ReaderErrorResult;
```

Omitted option fields use `enabled: true`, `prefixRatio: 0.5`, `minWordLength: 3`. The ratio is finite and within 0.1–0.9 inclusive; minimum length is a safe integer of at least two. Empty Markdown is a valid unchanged result. Do not normalize whitespace, line endings, Unicode or source syntax before calling the shared core.

| Tool          | Purpose                                                                                      | Result and UI metadata                                                                       |
| ------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `format_text` | Compute selected-text formatting or refresh the existing Reader after a user control change. | `structuredContent: ReaderResult`; a short status in `content`; no UI resource association.  |
| `open_reader` | Open an interactive Reader for explicitly selected original text.                            | The same result; tool metadata `_meta.ui.resourceUri` identifies the static Reader resource. |

Both handlers call one shared formatting boundary. Opening Reader requires one call, not a mandatory prior `format_text` call. Do not accept model-generated formatted content as authoritative renderer state. Each tool declares strict input/output JSON Schemas; the output is the object-shaped `ReaderToolOutput` union, discriminated by `ok`. Declare annotations `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`. These describe transformation with no durable changes or external fetches, not zero infrastructure telemetry. Use the supported no-auth tool declaration consistently with the connection settings.

The result contains formatted Markdown only once, in `structuredContent`; ordinary `content` reports changed/unchanged and any skip reason without repeating the passage. Original text reaches the UI through the complete tool-input notification; partial inputs must not activate formatting controls. Keep it separately from formatted output so every recomputation starts from the original. No content ID, transcript lookup or global server cache is needed. A qualified text-only host consumes structured Markdown from either tool without parsing an iframe; legacy clients that ignore it are not claimed as supported.

### 5.3 Limits and failure semantics

The selected Markdown limit is 256 KiB measured as UTF-8 bytes, matching the core. Reject larger service inputs before parsing; never truncate, silently split, or return an oversized unchanged echo. Cap the encoded HTTP request at 2 MiB and the encoded tool result at 2 MiB, separately from the text limit. Measure actual encoded bytes, including JSON escaping and inserted emphasis. Reject unsupported content encodings; do not allow compressed-body expansion to bypass ingress limits.

Malformed JSON-RPC/envelopes and unknown tools use the official SDK's protocol errors. Invalid arguments to a recognized tool follow the supported SDK validation path and negotiated [MCP tool error contract](https://modelcontextprotocol.io/specification/2026-07-28/server/tools#errors); record and test its native error envelope rather than manufacturing a success or assuming every validation error is a protocol error. Handler-owned validation/execution failures set `isError: true`, return `structuredContent: ReaderErrorResult` and a short safe status in `content`. Successful handlers set `isError: false` and return `ReaderResult`. Enforce consistency between `ok` and `isError`, cap messages at 256 characters and `retryAfterMs` to a nonnegative safe integer, and omit retry advice for invalid/oversized input. Include no source text or stack trace, including SDK-validation failures. The UI handles native SDK failures, the structured error branch and HTTP failures. Ingress body-limit/rate failures use HTTP 413/429 with a bounded explanation and `Retry-After` where appropriate.

`changed: false` is a successful result, not an error. Disabled formatting returns the original with `disabled`; ambiguous Markdown returns the original with `unsafe-markdown` and a visible explanation. Text with no eligible words is unchanged without a skip reason. Validate options and size before calling the core; an unexpected core `invalid-options`, `streaming` or `size-limit` within admitted inputs maps to `unavailable` as an internal contract failure, not successful formatting.

Bound synchronous parser work in worker threads: initially two workers and at most eight queued format jobs per service instance. Each job has at most five seconds of queue wait, three seconds of execution and an absolute eight-second deadline from admission. Expire a queued job without executing it; terminate/replace a worker that exceeds its execution or absolute deadline. A main-event-loop timer cannot interrupt a synchronous parser. Refuse excess work as `busy`; cancel queued work on request abortion and release its payload. Abort or bound already running work to the same deadlines, without retaining its result after cancellation. The UI times out after ten seconds, discards late replies and offers an explicit retry. Do not automatically replay repeated failures or retry oversized/invalid requests.

Initial end-to-end qualification targets are p95 below 1.5 seconds for 10 KiB and below three seconds for 100 KiB from the recorded test region, excluding user decision time. These are acceptance budgets, not measured claims. Record load, deployment resources, cold/warm state and observed limits; adjust through a reviewed spec change if qualification cannot meet them. The core retains its separate performance contract.

### 5.4 UI resource and interaction

Serve an immutable resource at `ui://stark-ai-focus/reader/1.0.0.html` with MIME `text/html;profile=mcp-app`. Changed resource bytes require a new versioned URI. Retain published resources while their tool schema is supported; document deprecation before withdrawing one. Only `open_reader` associates a tool with this resource. The UI uses the standard MCP Apps bridge via `@modelcontextprotocol/ext-apps`, capability detection and supported initialization/input/result notifications; do not build a parallel `postMessage` protocol.

The inline view contains a labelled original/formatted toggle, ratio slider (0.1–0.9), minimum-word-length input, Reset, Copy original and Copy formatted Markdown actions. Initialize the view from `options.enabled`: false selects Original, true selects Formatted. Selecting Original sets this Reader's `enabled: false` and shows its applied original immediately without a network call; selecting Formatted sets `enabled: true` and requests formatting when the current source/options have no matching result. Ratio/minimum-length edits in Original view update pending settings locally; they take effect when Formatted is selected. Reset restores all opening options, including enabled/view state, while retaining the currently applied source. Expose a source editor so users can paste/correct the received passage; require explicit Apply for source edits. Editing does not make an implicit tool call, overwrite the source message or enable conversational Bionic mode.

In Formatted view, committed option/source changes recompute from the current applied original using `format_text` through `App.callServerTool`, without another model turn or Reader card. In Original view, Apply updates the source locally and invalidates previous formatted output. Commit pointer changes on release, coalesce keyboard changes for 300 ms, allow at most one active refresh and retain only the latest pending choice. Match replies to the active source/options/view revision and discard stale replies. Keep original text available on errors and mark any previous formatted preview as stale; disable copying stale formatted output until refresh succeeds.

Hydrate only from validated input/results for this Reader instance; handle either notification order. If a restored view lacks original input, show available formatted text, disable recomputation/original-copy and ask the user to paste or reopen the passage. Do not infer the original by stripping Markdown. Keep state in active-component memory; no localStorage, IndexedDB, persistent widget-state copy, cross-device promise or hidden model-context update. Closing/uninstalling the plugin is not a request to delete the host's conversation history.

Copy only on an explicit action. Feature-detect clipboard access and provide a selectable read-only field for manual copying when unavailable. Preserve exact source for Copy original and exact tool-result Markdown for Copy formatted. Display loading/error/unchanged status. Support keyboard use, labelled controls, visible focus, contrast, zoom/reflow, text selection and host light/dark appearance; initially localize visible labels to German and English using the host locale. Fullscreen is an optional detected convenience, not a release dependency.

### 5.5 Rendering and data handling

Treat input/output as untrusted Markdown. Use an allowlisted Markdown renderer; never inject arbitrary raw HTML with `innerHTML`. Escape raw HTML, omit active attributes/embedded frames, block unsafe URL schemes, and render images as inert alt text without fetching destinations. Render math as inert source unless a separately qualified safe renderer is included. Code/links/math remain exact in copied Markdown even when the safe visual presentation is limited. Render eligible prose, headings, lists, emphasis and GFM tables without another Bionic transform in the browser.

Bundle UI scripts/styles in the static resource; no remote fonts, analytics or user-content network fetches. Declare empty external connection/resource/frame allowlists in `_meta.ui.csp` when tool calls use the bridge, and set `_meta.ui.domain` to the verified publisher-controlled app domain required for submission. That domain is release metadata, not permission to load user-supplied URLs. Test script markup, image beacons, `javascript:` links, SVG, CSS URLs and misleading tool instructions; no fixture may execute content or trigger an unsolicited request.

The publisher's service processes input in memory for the request and releases references when processing/queued work ends. No content database, response cache, input-derived fingerprint, request/response body logging or retained error payload is permitted. Apply the same exclusions to ingress/proxy logs, tracing, crash reporting and deployment-provider defaults. Allow aggregate counts, size buckets, timing, outcome codes, generated request IDs and build versions. Avoid health/diagnosis fields entirely.

Tool arguments/results can be part of the host's conversation history. The privacy notice distinguishes publisher processing-only retention from host storage; do not claim that MCP makes supplied text private from the host or deletes its history. No preference/write tools ship in v1.

## 6. Transport, deployment and operational boundary

Use one stable publisher-controlled public HTTPS endpoint with Streamable HTTP and anonymous read-only access. This follows the [authentication guidance](https://developers.openai.com/plugins/build/auth): v1 has no customer-account records or write actions requiring OAuth. No API key, account ID, service credential or database is requested from the user. Public endpoint/domain selection and ownership verification are release inputs; no endpoint is claimed to exist by this spec.

Use the official SDK transport and record the actual negotiated protocol revision in Inspector and native ChatGPT evidence. The [current MCP transport specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) and [OpenAI server examples](https://developers.openai.com/plugins/build/mcp-server) can describe different protocol eras. Do not assume the newest published revision is what ChatGPT negotiates, or hand-build a compatibility handshake. Application processing is stateless regardless of negotiated transport/session mechanics; transport sessions must never be treated as user identity or content storage.

Deployment supplies TLS, readiness/liveness, strict accepted origins/host handling through the SDK, body/deadline limits, worker admission and abuse controls. Reject unexpected browser origins when present without requiring Origin from legitimate server-to-server clients. Use trusted ingress metadata only for temporary rate-limit counters; never trust a model-supplied identity or arbitrary forwarded header. Shared host egress is not a user identifier. Set and test an explicit deployment-wide rate budget against worker capacity; report throttling accurately rather than promising per-user quotas without authentication.

Build an immutable service artifact containing the pinned formatter and versioned UI. Include source revision, service/formatter versions, lock digest, UI resource digests and tool-schema version in release provenance. A read-only readiness endpoint reports build/version readiness without user data or secrets. Record rollback to a qualified compatible service build and retention of published UI resources. No development tunnel, moving branch dependency or placeholder server is a production endpoint.

The operational service is required for the initial Reader product. Degraded conversational skills do not satisfy Reader release acceptance. Failure during use still leaves the user with the original passage and a usable conversational fallback while reporting the failed capability honestly.

## 7. Packaging and source contracts

Use the current root-manifest format from the [OpenAI package guide](https://developers.openai.com/plugins/build/plugins): root `plugin.json`, root `skills/`, root `mcp.json`, and OpenAI settings under `extensions.com.openai`. The portable plugin schema remains `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`; do not invent `schemaVersion: 2`. Omit the optional `.codex-plugin` fallback for this new product.

| Proposed source or output                                                                 | Owner                                                                                              |
| ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `plugins/stark-ai-focus.source.json` and `plugins/stark-ai-focus.source.schema.json`      | Product identity/version, exact two-skill membership, endpoint/auth, assets and contract snapshot. |
| `plugins/assets/stark-ai-focus/`                                                          | Original light/dark listing logos and Composer icons.                                              |
| `packages/focus-mcp/`                                                                     | Service implementation, static Reader assets, deployment artifact and owning tests.                |
| `scripts/plugin/package-focus-plugin.mjs`                                                 | Narrow product builder using safe-copy, provenance and reproducible-archive primitives.            |
| `scripts/plugin/validate-focus-plugin.mjs` and `scripts/validation/test-focus-plugin.mjs` | Descriptor, manifest, membership, archive and existing-product regression checks.                  |
| `docs/listing/openai/stark-ai-focus.md` and `skill-evals/stark-ai-focus/`                 | Publication/support/privacy runbook, composition cases and dated host/service evidence.            |
| `dist/openai/stark-ai-focus-<version>.zip`                                                | Generated package from canonical inputs; no committed adapter tree.                                |

The descriptor validates unique names, safe repository-relative source paths, explicit assets, product version and accessible publisher URLs. Development qualification may select internal candidates; a public package requires admitted sources. Record the channel in provenance. Fail on missing/unimplemented members, symlinks, untracked release inputs, path traversal, duplicate archive entries or unexpected payloads.

Root `mcp.json` uses `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json` and exactly one `mcpServers.focus` entry. Its fields are `type: "streamable-http"` and the qualified absolute HTTPS `url`. The service accepts anonymous requests. The Windows client rejects per-server `extensions` during registration. Configure the supported root manifest reference to that file. Validate actual upstream schemas; do not invent fields or put connection authentication under the plugin-level OpenAI extension. Candidate/public handoff rejects example/placeholder/localhost/non-HTTPS endpoints. Test fixtures can use isolated synthetic endpoints without producing a releasable ZIP.

Root `plugin.json` keeps name/version/portable identity, with onboarding/interface/listing metadata under `extensions.com.openai`. Describe both skills and selected-text Reader accurately. Starter prompts distinguish enabling preferences from opening Reader. Use real publisher/support/privacy URLs and packaged image paths. Only registered capability fields are allowed. Do not fabricate public IDs, credentials, tool results or demo evidence.

Include the generated allowlisted profile references and third-party notices described in ADR-0083. The remaining ZIP allowlist contains manifest, MCP connection configuration, canonical skill trees, listing assets, license, generated README and source manifest. The Reader resource and executable MCP/formatter dependencies live in the separately deployed service artifact, not in the ZIP or a local bootstrap. Exclude credentials, local state, lifecycle hooks, `node_modules`, runtime executables and requirements for a local shell. Copy skill metadata unchanged; repair canonical metadata rather than overlaying it during packaging.

Existing Developer V1 generators/profile membership remain unchanged. `scripts/lib/release-descriptor.mjs` and `scripts/lib/openai-projection.mjs` currently select Developer-specific semantics; do not pretend they accept an arbitrary new product. Reuse generic file/archive helpers and add a narrow Focus builder. Existing catalog subjects and accepted [ADR-0076](../adrs/0076-publish-selected-openai-profiles-in-parallel.short.md) ([Long, canonical](../adrs/0076-publish-selected-openai-profiles-in-parallel.long.md) · [Guide](../adrs/0076-publish-selected-openai-profiles-in-parallel.guide.md)) and [ADR-0077](../adrs/0077-protect-multi-profile-release-subjects-and-publication.short.md) ([Long, canonical](../adrs/0077-protect-multi-profile-release-subjects-and-publication.long.md) · [Guide](../adrs/0077-protect-multi-profile-release-subjects-and-publication.guide.md)) retain their boundaries.

## 8. First submission and release lifecycle

The [submission guide](https://developers.openai.com/plugins/deploy/submission) requires MCP in the initial ZIP and currently does not support adding it to an existing skills-only plugin. Therefore the first `stark-ai-focus` submission uses **With MCP** and an operational Reader service. No skills-only first publication or separate `stark-ai-focus-tools` companion is the chosen rollout. If an earlier skills-only draft exists, inspect its supported lifecycle and create the correctly typed candidate as needed; do not assume in-place conversion or mutate a published listing speculatively.

The current portal connects one MCP server per plugin; the package declares that one service. Complete verified endpoint/domain setup, tool scans, UI/CSP review, privacy/support information and actual host observations before claiming release readiness. The anonymous design needs no fabricated test login. Submission, approval and publication remain separately observed stages and require the relevant authorization.

Publish an admitted, changed Focus package as `focus-plugin.zip` in the protected catalog release under its `vX.Y.Z` tag, following [ADR-0086](../adrs/0086-release-affected-plugins-through-one-protected-pipeline.short.md) ([Long, canonical](../adrs/0086-release-affected-plugins-through-one-protected-pipeline.long.md) · [Guide](../adrs/0086-release-affected-plugins-through-one-protected-pipeline.guide.md)). Focus retains its independent plugin version; the release subject and generated handoff bind that version to the exact archive SHA-256. Protected service-artifact releases retain `focus-mcp-vX.Y.Z` tags, and the Bionic runtime keeps its independent release contract. The Git hosting pilot records the exact deployment ID and source revision separately, following [ADR-0087](../adrs/0087-consolidate-compatible-mcp-hosting-with-native-vercel-routing.short.md) ([Long, canonical](../adrs/0087-consolidate-compatible-mcp-hosting-with-native-vercel-routing.long.md) · [Guide](../adrs/0087-consolidate-compatible-mcp-hosting-with-native-vercel-routing.guide.md)).

Before portal upload, complete the [Focus release checklist](../listing/openai/stark-ai-focus.md#first-public-release) for the exact ZIP. Each handoff records the qualified endpoint, deployed service version and revision, deployment identity, formatter version, tool-schema version, UI URI/digests, negotiated protocol/SDK versions and dated Chat/Work evidence. Attach the signed service build digest for the protected artifact path or the distinct Git deployment observations for the Git hosting path; a Git observation does not attest a prebuilt service archive. Changing packaged skills or metadata produces a new plugin version. Service updates can be scanned and go live independently of a new ZIP under the current portal model; a ZIP digest alone cannot pin live service behavior.

Protect service deployment with authorized release intent and exact artifact checks. Keep schema-version-1 results compatible with published Reader resources, retain supported resource URIs and verify rollback. A breaking tool/authentication contract requires a reviewed migration and current portal compatibility checks; initial MCP inclusion does not promise every future server change is transparent. Preference synchronization and durable tasks remain deferred.

## 9. Implementation sequence

1. **Canonical workflows and shared core:** accept the dependency exception, review exact source pins and generate references/notices; create the Focus-owned router and scope controls, complete child Task 1 and Bionic skill routing assets. Add independent activation, detailed-output, exact-format and combined-mode cases. Gate: no medical inference, artificial task stopping, duplicate formatting or undeclared persistence. Local adapters can proceed alongside Reader work and are advertised only after child-plan qualification.
2. **Reader service contract:** implement shared schemas, strict validation, two tools, worker limits, SDK transport and static-resource delivery in `packages/focus-mcp/`. Pin formatter/SDK dependencies and add parity, limits, timeout/cancellation, concurrency and no-payload-log tests. Gate: deterministic core reuse, bounded stateless operation and useful text-only results.
3. **Reader component:** implement the versioned static UI, supported bridge, preview/source controls, copy fallback, safe Markdown rendering and German/English labels. Test notification ordering, stale replies, restoration without source, malicious content, keyboard operation and unavailable service. Gate: explicit selected-text processing, no content-triggered fetches and preserved source/copy bytes.
4. **Descriptor and package:** add product descriptor/schema, original images, listing guide and narrow builder/validator. Implement `validate:focus-plugin`; verify exact initial MCP membership, byte-identical canonical inputs plus reproducible generated references, reproducibility, rejected payloads and unchanged Developer outputs using isolated fixtures. Gate: no local-executor dependency; the packager rejects invalid or non-public HTTPS endpoint configuration. Packaging produces an artifact for the separately authorized service and native qualification in step 5; it does not require or establish deployment evidence.
5. **Service and ChatGPT qualification:** build/deploy an authorized candidate to its verified HTTPS endpoint and inspect it with MCP Inspector. Then bind that endpoint/build to a candidate ZIP and install the correctly typed private candidate. Run the section 3 platform matrix and matched end-to-end comparison; observe Chat and Work and Reader controls/fallbacks. Gate: capture exact host/protocol/asset/build evidence for FP-01 through FP-17; document unsupported surfaces honestly.
6. **Catalog release handoff:** after admission, the shared release workflow publishes the Focus ZIP and opens the issue with its version, download and SHA-256. Check the MCP deployment through the service workflow. Portal upload, review and publication remain separate actions.

The service package supplies `test`, `typecheck`, `build`, `test:pack` and `test:ui`; `test:ui` runs behavioral browser fixtures for the embedded component. Proposed repository commands are `pnpm run validate:focus-mcp`, `pnpm run validate:focus-plugin`, `node --test scripts/validation/test-focus-plugin.mjs`, and `node scripts/plugin/package-focus-plugin.mjs --channel candidate --output <path>`. Public packaging uses `--channel public` and admitted sources. These commands do not exist merely because this specification names them. Use existing formatter/quality gates for changed boundaries; run child owning checks when the Bionic contract changes. Native host/deployment checks are not replaced by source-string tests or a valid archive.

## 10. Acceptance and user verification

| ID    | Required evidence                                                                                                                                                                                                            |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FP-01 | Exactly two implemented original skills, one canonical source each, byte-identical packaged metadata/assets and no planned-skill placeholders.                                                                               |
| FP-02 | Root manifests/onboarding validate; the first ZIP declares one real HTTPS Reader MCP with anonymous auth; no hook/local executable requirement.                                                                              |
| FP-03 | Current-conversation activation/auto/manual/status/off/reset works in observed Chat and Work without shell/account-setting writes; conversational operation survives service outage.                                         |
| FP-04 | Density, detailed requests and next-action presentation preserve task completion, citations, code, JSON and artifacts.                                                                                                       |
| FP-05 | Skills activate/disable independently, compose once and retain existing choices; Reader settings do not mutate conversation or installed preferences.                                                                        |
| FP-06 | Clear cloud/local routing and explicit selected-text boundaries; no unrelated transcript, hidden instruction, URL or file is sent/fetched.                                                                                   |
| FP-07 | Exact membership/provenance and reproducible ZIP; independent Focus/service/formatter versions; selected Focus ZIP bound to the catalog tag and subject, retaining the required Developer pair and Portable.                 |
| FP-08 | Candidate admission, artifact validation, native observation, domain/connection setup, portal scan/review and publication have separate dated evidence.                                                                      |
| FP-09 | Both tools use one pure formatter with parity fixtures, strict schemas, byte/response limits, unchanged/error distinctions and usable headless results.                                                                      |
| FP-10 | Reader opens and all controls/copy/source-edit paths work on each advertised surface, including `enabled: false` followed by Formatted and Reset; stale replies, notification order and missing restored source are handled. |
| FP-11 | Inert rendering, CSP, keyboard/contrast/reflow and hostile fixtures pass; no unintended requests, payload logs or durable source/settings storage.                                                                           |
| FP-12 | Worker/queue/rate/deadline bounds, cancellation, overload and outage recovery pass at recorded load; negotiated protocol/SDK and latency results are captured.                                                               |
| FP-13 | Exact deployed service/formatter/UI and ZIP provenance match; compatible service rollback works with published Reader resources.                                                                                             |
| FP-14 | First-release evidence covers a working Reader and MCP connection under the same plugin identity; a skills-only package or dummy endpoint cannot pass.                                                                       |
| FP-15 | Section 3 routing and platform fixtures pass per claimed scope, including explicit-only Megacave, independent Ponytail, isolated handoffs and off across supported lifecycle events.                                         |
| FP-16 | Rebuilding the five references from reviewed pins reproduces their digests and notices. No upstream hooks, executables, registrations or mutable state are packaged.                                                         |
| FP-17 | Matched end-to-end trials record total usage and quality for all three baselines; the chosen defaults satisfy the section 3 decision rule.                                                                                   |

User verification begins in a new Chat conversation. Activate adaptive focus-mode without Bionic, ask for a detailed explanation, then enable Bionic and request prose plus exact code/JSON. Confirm detailed output, exclusions and conversation-scoped status. Open a selected passage in Reader, compare the received original, correct it through the source editor if needed, adjust controls, reset and copy both versions. Verify protected syntax and unchanged text outside added emphasis. Reader control changes must not change subsequent conversation preferences.

Repeat on Work without shell calls; test keyboard/zoom and clipboard-denied fallback. Use synthetic fixtures for malicious markup, exact UTF-8 limits, invalid options and unavailable/throttled service. A second Reader and rapid changes must not display another instance's input or a stale result. Disable conversational preferences separately; a new conversation must not claim automatic persistence. Test plugin removal, restoration with missing source and a supported old UI against a compatible service update. Record actual behavior/failures per surface rather than extrapolating one successful run to every host.

## 11. Source challenge, risks and completion

The prior skills-only plan solved conversational style but deferred the interactive Reader and would have created a later identity constraint. The maintainer now selected a real service-backed Reader in the first product. Instruction-only features still use skills; deterministic selected-text conversion and embedded controls justify the service. Documented submission/UI contracts support this architecture, while native observations establish actual surface availability. They do not prove global prompt compliance, host privacy policy, account eligibility or support for every protocol revision.

Added costs are a continuously reachable service, untrusted Markdown rendering, bounded anonymous traffic and keeping a hosted API compatible with cached UI/package versions. One shared core, strict selected-input boundaries, safe rendering, request isolation, minimal non-content telemetry and version-bound release evidence address those costs. MCP is not an output interception mechanism. The router owns selection and packages only reviewed licensed references. Recheck mutable upstream schemas and submission rules before implementation/publication without rewriting accepted existing-product contracts speculatively.

The private first-release candidate is done when FP-01 through FP-07 and FP-09 through FP-17 pass for its advertised surfaces and FP-08 records the exact achieved stage. Both skills, Reader and deployed service must work; public submission/publication remain pending until separately authorized. Public release adds admission and portal/publication gates. This documentation change is done when parent/child contracts and proposed ADRs are coherent and relevant formatting, link, ADR and hosted checks pass. No missing Reader/service work may be concealed behind a skills-only MVP completion claim.
