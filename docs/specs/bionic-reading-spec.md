# Bionic Reading skill and runtime specification

Status: Approved for implementation by the maintainer on 2026-12-02.
Owner: stark-ai-de.
Source review date: 2026-12-01.
Repository baseline: `09a8b5f47780d77aadd3d57c3665910765b47e32`.
Proposed skill: `bionic-reading`.
Proposed runtime package: `@stark-ai/bionic-reading`.
Parent product: [stark AI Focus plugin](focus-plugin-spec.md).

Verify that router auto/manual/off/reset and Ponytail selections leave Bionic state untouched. Apply emphasis once to eligible prose after routing. Reader controls affect only the open view. The [parent routing matrix](focus-plugin-spec.md#3-adaptive-output-routing) owns cross-axis fixtures.

## 1. Outcome and authorization

Provide one portable skill that enables, updates, diagnoses and removes Bionic Reading for a selected coding agent. The skill chooses a supported display extension where available and a persistent prompt integration otherwise. Develop the extension and installer in this repository as a separately versioned workspace package. The independently named Focus plugin also provides a conversational ChatGPT Web route from the same canonical skill; that route does not run the local installer. Its first release includes a separate selected-text Reader route through MCP, consuming this package's pure formatter under the parent contract.

The maintainer requested a final, implementation-ready specification and pull request in `stark-ai-de/agent-skills`. This document fixes the initial architecture, command contracts, algorithms and delivery sequence. The maintainer accepted the ADR on 2026-12-02; implementation, personal installation, package publication, catalog promotion and merge remain separate actions.

This specification describes prefix emphasis as a user preference. It makes no claim about reading speed, medical benefit or equivalence to a proprietary algorithm. Repository documentation, source files and machine-readable artifacts remain normally formatted; examples demonstrate the presentation preference.

The durable ownership decision is [ADR-0081](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) ([Long, canonical](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · [Guide](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)). The [implementation plan](bionic-reading-implementation-plan.md) decomposes this contract into reviewable deliveries.

## 2. Scope and delivery boundary

The first release targets a native Pi extension, a Codex CLI instruction adapter, a Claude Code output-style adapter, an OpenCode instruction-file adapter and a ChatGPT Web conversation-instruction route through the Focus plugin. Each integration is advertised as supported only after its own qualification evidence exists. A working Pi/Codex increment may be reviewed before Claude/OpenCode qualification; it must disclose the narrower support set.

Required capabilities are:

- One finite skill workflow inventory: `setup`, `update`, `doctor`, `uninstall`.
- Selection of the executing agent by trustworthy host evidence, with an explicit target override.
- Personal-profile installation only in v1 for local coding agents, with read-only diagnosis of project overrides.
- Current-conversation activation in ChatGPT Web through the installed Focus plugin, without a local executable or account-global setting change.
- Deterministic, Markdown-aware rendering for Pi, the same pure formatter for the parent-owned Reader service, and an original shared prompt template for other supported clients.
- Owned configuration changes, repeatable setup, bounded updates, drift diagnosis and removal that preserves later user changes.
- A versioned compatibility manifest, JSON CLI results, fixture tests, native-host qualification and independent npm release ownership.
- A clearly reported manual prompt fallback when the target cannot be configured automatically.

Excluded from this feature release are project-scope writes, incremental formatting of unfinished responses, browser extensions, Open WebUI, ChatGPT account settings, Cursor settings automation, arbitrary third-party agents, general-purpose custom frontends, response-rewriting lifecycle hooks, terminal prototype patches, model-provider middleware, historical transcript rewriting and changes to other reading preferences. These are possible later adapters, not implied support. The dedicated Reader UI and MCP service are part of the Focus plugin's first release and are owned by the parent specification, alongside broader response-structure preferences. This exception does not imply support for arbitrary frontends or transcript-wide rendering. Personal profiles and final-response rendering keep the local implementation bounded; project precedence still matters for diagnosis.

The spec PR changes documentation and its indexes only. It creates no installable skill, package implementation, dependency, workflow, runtime configuration or generated plugin projection.

## 3. Verified sources and challenged assumptions

The evidence below establishes upstream interfaces. It is not a record of successful installation of this feature. Mutable documentation must be rechecked against the actual installed client at implementation and qualification time.

| Source                                                                                                                                                                                                                                                                                                                                                                                                                   | Observation                                                                                                                                                       | Consequence                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| [Pi extension documentation at v1.7.0](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/docs/extensions.md) and [types](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/src/core/extensions/types.ts)                                                                                                   | `registerMarkdownTransformer` is synchronous, interactive and display-only; explicit message filters are available.                                               | Use the native API and filter exclusively to `assistant`. Never rewrite session messages.                               |
| [Pi changelog](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/CHANGELOG.md)                                                                                                                                                                                                                                                                                    | The transformer appeared in 0.84.0; `messageTypes` arrived in 1.5.1. The source reviewed is released v1.7.0, commit `fb0fe823539f6d04850f6e34748c01f01f212e1f`.   | Qualify v1.7.0 first. A feature floor of 1.5.1 is not proof of compatibility with every release above it.               |
| [Pi packages](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/docs/packages.md), [CLI](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/docs/cli.md) and [configuration source](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/src/config.ts) | Package installation is native; exact versions remain pinned. `getAgentDir()` must be resolved at use time because `--agent-dir` is applied after module loading. | Use a permanent versioned package, preserve scope and profile, and avoid a temporary-checkout extension path.           |
| [Codex instruction discovery](https://developers.openai.com/codex/guides/agents-md)                                                                                                                                                                                                                                                                                                                                      | `CODEX_HOME` overrides the default home; the first non-empty global `AGENTS.override.md` or `AGENTS.md` is used.                                                  | Update one managed block in the effective file; never create an override solely for formatting.                         |
| [Codex hooks](https://developers.openai.com/codex/hooks)                                                                                                                                                                                                                                                                                                                                                                 | `PostModelRequest` is diagnostic-only.                                                                                                                            | A lifecycle hook is not a supported display transformer.                                                                |
| [Claude Code output styles](https://code.claude.com/docs/en/output-styles) and [settings](https://code.claude.com/docs/en/settings)                                                                                                                                                                                                                                                                                      | User styles and `outputStyle` selection are supported. A custom style can preserve coding instructions with `keep-coding-instructions: true`.                     | Install a named style and change only the selected setting, with an existing-style conflict policy.                     |
| [OpenCode instructions](https://opencode.ai/docs/instructions/) and [configuration](https://opencode.ai/docs/config/)                                                                                                                                                                                                                                                                                                    | Configured instruction paths are additive. Creating global `AGENTS.md` suppresses the fallback to global `CLAUDE.md`.                                             | Add a dedicated prompt file to `instructions`; do not create global `AGENTS.md`.                                        |
| [OpenCode TUI plugins](https://opencode.ai/docs/build/plugins/cli)                                                                                                                                                                                                                                                                                                                                                       | The documented Markdown API exposes code-block renderers; this does not establish ordinary prose transformation.                                                  | Keep the initial OpenCode integration prompt-based. Revisit only after a supported prose API is verified.               |
| [Cursor rules](https://cursor.com/docs/context/rules)                                                                                                                                                                                                                                                                                                                                                                    | User rules are documented as a settings UI feature; an automated global file contract was not established in this review.                                         | Offer a copyable prompt; do not write undocumented application settings.                                                |
| [Agent Skills specification](https://agentskills.io/specification), [repository services](../services.md), [spec policy](../specs.md)                                                                                                                                                                                                                                                                                    | Skills can remain thin workflows while a workspace owns executable software. Repository specs are working contracts; durable ownership belongs in ADRs.           | Keep one canonical skill and one runtime package, with this public planning artifact and a proposed ADR.                |
| [ChatGPT skill distribution](https://learn.chatgpt.com/docs/build-skills)                                                                                                                                                                                                                                                                                                                                                | Plugin-bundled skills are supported in ChatGPT Web Chat and Work; activation loads instructions.                                                                  | Provide a qualified conversational route through the Focus plugin; installation alone is not account-global activation. |

Earlier suggestions that all agents could share a renderer, that Cursor user rules could be installed through a known file API, or that a successful config write proves activation are explicitly not part of this design. Presence of an agent executable or configuration directory is also insufficient evidence that it is the executing client.

## 4. Architecture and ownership

The skill is the operational entry point. The package owns executable detection, planning, configuration editing, rendering, installation state and canonical prompt generation. The skill applies its generated prompt asset directly for the conversational ChatGPT route; it does not bootstrap the package for that route. Host adapters contain only the differences required by their supported integration surfaces. The parent-owned `packages/focus-mcp/` consumes the public pure transform for completed, explicitly selected Reader input; it does not copy the formatter or use installer internals. Reader requests are a separate plugin tool route and do not add workflows to this skill's four-workflow inventory.

```mermaid
flowchart TD
  S["Portable skill"] --> P["Resolve target and plan"]
  P --> C{"Supported capability"}
  C -->|"Pi renderer"| R["Native extension"]
  C -->|"Prompt integration"| I["Owned instructions or style"]
  C -->|"Unverified target"| M["Manual prompt and diagnosis"]
  R --> V["Verify effective state"]
  I --> V
```

| Proposed path                                                                 | Responsibility                                                                                                        |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `incubator/skills/productivity/bionic-reading/SKILL.md`                       | Initial candidate workflow and activation rules.                                                                      |
| `incubator/skills/productivity/bionic-reading/references/supported-agents.md` | Small host matrix, evidence levels and fallback limitations.                                                          |
| `incubator/skills/productivity/bionic-reading/references/workflows.md`        | Scope, examples, conflicts, verification and recovery guidance.                                                       |
| `incubator/skills/productivity/bionic-reading/assets/fallback-prompt.md`      | Generated byte-identical copy of the package's canonical template for offline/manual use; never edited independently. |
| `packages/bionic-reading/src/core/`                                           | Pure text segmentation and Markdown source edits.                                                                     |
| `packages/bionic-reading/src/hosts/`                                          | Codex, Claude Code, OpenCode and Pi target resolution and installation plans.                                         |
| `packages/bionic-reading/src/install/`                                        | Owned edits, state, transactions, drift checks and compensation.                                                      |
| `packages/bionic-reading/src/pi.ts`                                           | Native Pi extension, live options and session commands.                                                               |
| `packages/bionic-reading/src/cli.ts`                                          | Stable human and JSON CLI contract.                                                                                   |
| `packages/bionic-reading/assets/fallback-prompt.md`                           | Single canonical prompt template.                                                                                     |
| `packages/bionic-reading/compatibility.json`                                  | Versioned capabilities and references to qualification evidence.                                                      |
| `packages/bionic-reading/test/`                                               | Runtime, installer, packaging and fixture tests.                                                                      |
| `skill-evals/bionic-reading/`                                                 | Activation cases, native-host runs and promotion evidence; not runtime payload.                                       |

Use the repository's existing pnpm ownership, native TypeScript 7 lane and shared `@servrox/code-quality` policy. Do not copy lint rules, weaken existing checks or downgrade the compiler to satisfy a new dependency. Build with the repository's Node.js 24.18.0-or-later development lane; distribute ESM JavaScript targeting ES2022 and declarations compatible with Node.js 22.19.0 or later, matching the reviewed Pi release's [runtime floor](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/package.json). Avoid Node 24-only runtime APIs and qualify the packed artifact on both the consumer floor and development runtime. Consumers do not need TypeScript, pnpm or Bun to load the extension. Bun remains a repository execution candidate under the existing runtime matrix; it is not an end-user prerequisite. Use Node's built-in test runner for package tests; no new test framework is required.

Keep one runtime package initially; the broader plugin has its own distribution identity and does not rename or absorb the formatter package. Its public exports are `.` for pure transformation and `./pi` for the extension, plus the `bionic-reading` CLI binary. Installer internals are not public library APIs. Split packages only when actual consumers or release constraints justify the additional boundary.

The package must work from its packed npm tarball in a clean directory. It must not import repository-relative paths, depend on a sibling skill checkout or obtain code from a moving Git branch at runtime. The skill resolves a qualified package release or uses an explicitly supplied local development build. No path such as `../../packages/bionic-reading` is valid for an installed standalone skill. A maintainer generation step copies the canonical prompt template into the skill asset and validates byte identity, so manual fallback remains available offline without creating a separately maintained prompt.

## 5. Skill workflow and authority contract

| Workflow    | Intent                                                                                 | Required result                                                                            |
| ----------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `setup`     | Enable or reconcile Bionic Reading for the selected agent and scope.                   | Apply a compatible integration and report effective state, changed paths and verification. |
| `update`    | Advance an owned installation to a selected qualified stable package release.          | Preserve host, profile, scope and preferences; migrate only owned state.                   |
| `doctor`    | Explain whether the integration is present, loaded, shadowed, incompatible or drifted. | Read-only diagnosis with the smallest actionable follow-up.                                |
| `uninstall` | Remove this feature from the selected host and scope.                                  | Remove only owned additions; preserve later user edits and report residue/conflicts.       |

For local targets, the table describes persistent personal installation. In ChatGPT Web, the same workflow names map to the explicitly different conversational actions in section 9; no local installation receipt or fake config path is produced.

For clear authorized intent, announce the selected route and concrete target and proceed. Reuse authorization already established in the conversation. A bare invocation, an options request or materially ambiguous intent shows the complete four-workflow inventory and asks the smallest necessary question. Reading a skill or diagnosing a broken setup must never implicitly install software.

The only v1 filesystem installation scope is personal because this is a reading preference. Announce the selected profile before writing. A request to enable the feature in the current known local agent authorizes its ordinary personal integration, subject to the host's actual permission controls. A project-scope request returns an unsupported-scope result without writes; configuring other installed agents or another machine requires explicit target intent. Do not request approval again solely because a deterministic installer performs already-authorized writes.

The skill must distinguish executing agent, installation target, machine and frontend. Examples:

- Pi executing locally, request to enable here: resolve the active Pi profile and install the native extension.
- Codex executing locally, request to enable here: manage the effective Codex instruction file.
- Codex executing locally, explicit request to configure Pi: target Pi only, using an explicit profile.
- ChatGPT Web with the Focus skill available, request to enable here: apply the conversation instruction route and state its scope; do not install a CLI in a cloud shell.
- ChatGPT/cloud shell, request to enable desktop Codex: produce a concrete local installation handoff unless a verified connection to that desktop is available. Writing a cloud home directory does not enable the user's desktop.
- Multiple binaries found, no reliable active-host context: request target selection; do not configure every discovered client.

No setup flow silently edits system-wide config, managed enterprise policy, shell startup files, unrelated hooks or application binaries. A permission denial, read-only target or unrecognized settings format yields a bounded diagnosis and reviewable plan.

## 6. Host selection and compatibility

Resolve in this order: explicit user target, trusted runtime-provided host context, then documented and corroborated environment evidence. An LLM's model name, parent-process guess, installed binary or directory existence alone is not authoritative. An explicit target can differ from the executing agent.

For CLI-managed installations, record the target client version when available, canonical personal config root, strategy and source of identification. The canonical config root identifies the profile; a display name is not a second installation identity. For `setup` and `update`, require a version covered by a qualified capability record. `doctor` and `uninstall` can resolve an existing owned profile without the executable or current version. Inspect the current working directory for applicable project overrides without writing project files. Configuration paths follow the selected client's supported rules; a generic `$HOME` heuristic is not an adapter.

| Target                                          | Initial strategy          | Root/precedence requirement                                                                                            | Activation proof                                                                      |
| ----------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Pi interactive CLI                              | Native renderer           | Resolve `getAgentDir()` when used; respect `PI_CODING_AGENT_DIR` and v1.7.0 `--agent-dir`; diagnose project shadowing. | `/reload` or new session, extension loaded, sample displayed.                         |
| Codex CLI                                       | Prompt block              | `CODEX_HOME` or default home; first non-empty global override/normal instruction file.                                 | Fresh run/session loads the effective block; observe a prose response.                |
| Claude Code                                     | Output style              | `CLAUDE_CONFIG_DIR` or default home; user/project/managed selection precedence.                                        | New session for a newly created style; selected style and response observed.          |
| OpenCode                                        | Configured prompt file    | Version-specific resolver for global `opencode.json(c)` and supported overrides; instructions merge.                   | Fresh session or documented reload, resolved instruction included, response observed. |
| ChatGPT Web with Focus available                | Conversation instructions | Use the packaged skill/template; no inferred config root or local installation.                                        | Explicit invocation, current-chat preview and observed subsequent responses.          |
| Cursor, ChatGPT without the skill, unknown host | Manual prompt             | No inferred app-config location.                                                                                       | User-applied instructions; do not report an automated installation.                   |

The compatibility manifest distinguishes `documented`, `fixture-tested` and `native-qualified`. Each native-qualified record contains host/version, OS, profile mode, package revision, test commands, date and result. Range claims require evidence for the claimed contract; a discovered method alone cannot imply support for all versions. Unknown major versions and undocumented config-root overrides default to manual planning until qualified. A supported release within a qualified range may use a documented capability probe without a new full qualification on every installation.

Pi v1.7.0 is the first concrete qualification target. Stable Codex, Claude Code and OpenCode versions must be selected and recorded at implementation time; this source review does not invent version floors from mutable web docs. The development sandbox's CLI version is not evidence about the user's installation. ChatGPT Web evidence records the observed Chat/Work surface, date, plugin release and model where visible; do not fabricate a desktop client version for a web observation.

## 7. Pure rendering contract

The core accepts original Markdown and returns display Markdown. It never mutates an input object, edits a file, makes a model call, performs network I/O or reads installation state.

```typescript
export interface BionicOptions {
  enabled: boolean;
  prefixRatio: number;
  minWordLength: number;
}

export interface RenderContext {
  isStreaming: boolean;
}

export interface TransformResult {
  markdown: string;
  changed: boolean;
  skippedReason?: "disabled" | "streaming" | "invalid-options" | "unsafe-markdown" | "size-limit";
}

export function transformMarkdown(
  markdown: string,
  options: Readonly<BionicOptions>,
  context: Readonly<RenderContext>,
): TransformResult;
```

Defaults are `enabled: true`, `prefixRatio: 0.5`, `minWordLength: 3`. A missing extension options file uses those defaults; a malformed existing file is a distinct error. The ratio must be finite and between 0.1 and 0.9 inclusive. Minimum length must be a safe integer of at least two, and `enabled` must be a boolean. The public transform returns the original input with `invalid-options` for invalid options. Reject malformed persisted options at load time; the extension reports the error once and leaves output unchanged until valid options are available.

For an eligible word with `n` grapheme clusters, emphasize the first `min(n - 1, max(1, ceil(n * prefixRatio)))` clusters. Count user-visible graphemes, not UTF-16 code units. Use `Intl.Segmenter("en", { granularity: "word" })` and a grapheme segmenter with the same explicit locale, excluding non-word and technical tokens. This fixes locale choice rather than inheriting the operating system's default. Record the runtime's ICU version in qualification. Initial correctness fixtures cover English and German, accented characters and mixed Unicode; do not claim language-specific readability for every script. Unsupported or ambiguous segments pass through unchanged.

At the default settings, `Reading helps us focus.` renders as `**Read**ing **hel**ps us **foc**us.`. Plain visible characters, spelling, spacing and punctuation remain identical.

### Markdown preservation

Use `unified@11.0.5`, `remark-parse@11.0.0` and `remark-gfm@4.0.1`, reusing the repository's current parser lane, with [`remark-math@6.0.0`](https://github.com/remarkjs/remark-math/blob/6.0.0/packages/remark-math/package.json) and [`remark-frontmatter@5.0.0`](https://github.com/remarkjs/remark-frontmatter/blob/5.0.0/package.json) to protect math and YAML/TOML frontmatter. Configure frontmatter only at the document start. Use parse-only processing and mdast source positions; do not stringify the tree. Qualify these selected versions against Pi's Markdown fixtures; an unsupported syntax is preserved, not reinterpreted as prose. Record runtime dependencies and licenses in the package. Whole-document regular-expression replacement and stringify-based Markdown normalization are not acceptable implementations.

Apply edits to original source spans from right to left. Unist [source offsets](https://github.com/syntax-tree/unist#point) count UTF-16 code units, so use JavaScript string offsets for edits and UTF-8 bytes only for the size limit. Outside inserted emphasis delimiters, preserve original bytes, line endings and Markdown syntax. Only transform a text leaf when its raw source slice equals its decoded `value`; escaped/entity spans that fail this equality remain unchanged.

Configure math with `singleDollarTextMath: true` and frontmatter with `['yaml', 'toml']`. Raw `\(...\)` / `\[...\]` math is outside that parser contract; conservatively return the original message when those delimiters occur. Preserve an entire prose block containing inline HTML or unsupported inline syntax, because skipping only the HTML tag node would still transform its contents.

| Construct                                                                              | Required treatment                                                          |
| -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Plain paragraphs, headings and list text                                               | Transform eligible words while retaining structural markers.                |
| GFM table cell prose                                                                   | Transform eligible words; retain separators, alignment and table structure. |
| Fenced/indented code and inline code                                                   | Preserve byte-for-byte, including fence info and unfinished fences.         |
| Existing strong/emphasis/strikethrough content                                         | Leave the entire formatted subtree unchanged.                               |
| Links, autolinks, link labels, image syntax and reference definitions                  | Preserve the complete construct, including destinations and titles.         |
| Math, HTML, comments, frontmatter and unsupported extension syntax                     | Preserve; fall back conservatively if boundaries are ambiguous.             |
| Blockquotes                                                                            | Preserve as quoted material by default.                                     |
| Bare URLs, emails, paths, flags, version strings, numbers and recognizable identifiers | Preserve the complete token.                                                |
| Emoji, combining characters, zero-width joiners and non-letter symbols                 | Never split or delete graphemes.                                            |

Use small lexical rules for technical tokens within already-parsed text; do not treat them as a replacement Markdown parser. Tests must cover POSIX and Windows paths, camelCase, snake_case, dotted names, slash-separated identifiers and CLI flags. A renderer cannot reliably infer every unmarked identifier or quotation. Inline-code/quote markup is the guaranteed preservation boundary; for an exact unmarked passage, users can disable display formatting. Do not claim semantic classification that the implementation cannot prove.

Disabled output is byte-identical to input. Re-rendering the original input with the same options/context is deterministic. A second transformation of this package's result must not add emphasis around the remaining suffixes: reject word fragments immediately adjacent to a protected inline node's source boundary, as well as words inside that node. This conservative rule protects `**Read**ing` and `Re**ad**ing` without reconstructing text through markup. Other extensions may supply emphasis, so avoid dependence on hidden package-specific marker comments.

Before returning changed output, parse the candidate with the same plugins. Require each inserted delimiter pair to form exactly its intended strong node. Unwrap only those generated nodes, coalesce adjacent text nodes and compare with the original tree after removing source positions. Any structural/value difference or mismatched generated node returns the original input with `unsafe-markdown`. Source-byte preservation alone cannot prove that new delimiters preserve Markdown interpretation; this round-trip check is part of the measured transform cost.

### Streaming and failure behavior

While `isStreaming` is true, return the entire original input byte-for-byte with `streaming`; do not parse or insert emphasis. After completion, transform safely parsed prose in the complete response. Users see normal text while tokens arrive and prefix emphasis when the response finishes. This avoids an unproven incremental block-stability algorithm and keeps references, unfinished fences and split graphemes safe.

For completed input, preserve unresolved reference-like constructs, unmatched delimiters and syntax whose protected boundary is uncertain. If a safe range cannot be established, return the original message with `unsafe-markdown`; parse errors never escape into the host. All-prefix fixtures must exercise every split of representative Markdown inputs and assert exact identity while streaming, then the expected final transform.

Do not use a mandatory persisted message ID for caches: live Pi messages may have no ID. Prefer no cache initially. If profiling justifies one, bound it by bytes and entries, include original content/options/context in the key and never retain user content beyond the active session.

Use a maximum transformed input size of 256 KiB measured as UTF-8 bytes; larger inputs pass through unchanged with `size-limit`. Check options, disabled/streaming state and size before parsing, in that order. Benchmark 10 KiB and 100 KiB prose/mixed-Markdown fixtures, repeated final renders and width changes on a recorded runtime and machine; verify streaming uses the pass-through path. A median 10 KiB final render under 10 ms and p95 under 25 ms are initial qualification budgets, not measured claims. If the budget is missed, optimize or document a reviewed lower size limit before release. A synchronous callback has no reliable post-start timeout; the size guard and algorithmic behavior are the safeguards.

The initial Pi adapter uses a separately measured 2 KiB UTF-8 synchronous display cutoff; larger completed assistant messages pass through unchanged in Pi. This host cutoff does not change the public pure formatter's 256 KiB contract or the parent Reader/MCP route. Linux-native Node.js 24 measurements found 2 KiB to be the largest tested size whose warmed final renders and repeated redraws met both budgets for prose and mixed Markdown; 5 KiB mixed Markdown did not. Cold-process measurements are recorded separately and are not disguised as callback latency. No display cache is included because repeated 2 KiB redraws met the budget without one. See the [dated implementation evidence](../../skill-evals/bionic-reading/runs/2026-12-02-pi-render-budget.md).

## 8. Pi extension contract

Use the public API from `@earendil-works/pi-coding-agent`:

```typescript
pi.registerMarkdownTransformer(
  (markdown, context) => {
    if (context.messageType !== "assistant") return markdown;
    return transformMarkdown(markdown, currentOptions, {
      isStreaming: context.isStreaming,
    }).markdown;
  },
  { messageTypes: ["assistant"] },
);
```

Register once per extension load. The default upstream filter also includes user and thinking content, so both the explicit options and defensive assistant check are intentional. The extension affects ordinary assistant Markdown in the interactive UI only. It must not modify user messages, thinking, tools, custom messages, summaries, changelogs, model requests, transcript storage or machine-readable print/JSON/RPC output.

Restored sessions and terminal resize must render correctly. Copy/export behavior follows the supported Pi interface and must be observed during qualification; stored/exported source text must remain original where the exporter consumes session data. Do not promise that copying selected terminal glyphs has unchanged rich-text formatting.

Read extension options only from `<effective Pi agent directory>/bionic-reading.json`. Do not load project option files in v1. Resolve profile paths when loading or reloading, not at module import time. Render callbacks use an immutable in-memory snapshot and perform no file reads or writes.

Expose `/bionic on`, `/bionic off` and `/bionic status` as session controls. Session toggles do not persist configuration. Persisted option changes use the skill's `setup` reconciliation/CLI so one ownership mechanism controls disk writes. Status includes selected scope, strategy and options without dumping conversation content.

The package manifest declares `pi.extensions: ["./dist/pi.js"]` and `keywords: ["pi-package"]`. Pi host packages are peer dependencies using the upstream-prescribed `"*"` range and are not bundled. Mark the Pi peer optional using `peerDependenciesMeta`, qualify this manifest with Pi, and isolate all host imports to `./pi`. Installing the CLI for Codex must not install Pi or require it to load the root export. Store qualification ranges in `compatibility.json`; do not use the peer declaration as a compatibility claim. Core parser dependencies must be included in the published dependency closure.

Installation uses the native package manager with the exact version of the executing installer release. `pi install` defaults to personal scope; never emit `--local` in v1. Capture the selected profile, exact source and effective package declaration. Avoid temporary local paths. A project declaration for the same package that shadows the personal installation is a conflict for that working directory; report it without modifying the project.

For updates, select the new qualified version explicitly. Running an update against a pinned source does not upgrade the pin. Bare `pi update` may update Pi itself, and `pi update --extensions` affects all packages; neither is allowed for this feature. Remove only the owned source using the documented package removal command. Verify effective declarations after each change and request `/reload` or a new session where needed.

The native route must not install a prompt fallback. If this installer previously owned a prompt fallback for the same target, a switch to native rendering removes it as part of the planned transaction. Unrelated third-party formatting instructions are diagnosed as potential double formatting and remain untouched.

## 9. Prompt adapters

The shared template applies prefix emphasis only to human-facing conversation prose, preserves structure, and explicitly excludes tool inputs, code, paths, URLs, identifiers, math, JSON, generated/edited files, exact quotations and explicit plain-text output. It does not alter brevity, reasoning depth, language, tool selection, task execution or coding behavior. An explicit request for exact/plain output takes precedence for that response.

The template is original repository material, not copied from another skill. It contains two short examples and inserts the selected ratio/minimum-length settings. It states that prompt compliance is best effort. Model-generated emphasis changes output tokens and session content; installation must not describe a prompt route as display-only or token-free.

For settings edits, use [`jsonc-parser@3.3.1`](https://github.com/microsoft/node-jsonc-parser/tree/v3.3.1), not its development prerelease. Parse with `parseTree`, collect syntax errors and reject duplicate decoded property names recursively. Claude's strict JSON rejects comments/trailing commas; OpenCode's qualified JSONC dialect permits them. Preserve unknown properties. For insertion/replacement, apply `modify`/`applyEdits` without whole-document formatting; recompute offsets after each edit. For deletion, use scanner/token boundaries to remove only owned nontrivia tokens and the necessary comma, retaining neighboring comments/whitespace. Reparse and assert unchanged unrelated values/bytes after every edit. Do not concatenate independent edit results or use broad stringify-based rewriting.

### Codex CLI

Resolve the effective user instruction file after checking `CODEX_HOME` and non-empty `AGENTS.override.md`. If neither file is effective, create `AGENTS.md`; never introduce `AGENTS.override.md` merely for this preference. Append one owned section delimited by:

```markdown
<!-- stark-ai:bionic-reading:start schema=1 -->
<!-- managed formatting instructions -->
<!-- stark-ai:bionic-reading:end -->
```

Preserve bytes outside the owned section. Multiple, nested or unmatched markers are a conflict. An existing user-authored section with a similar name is not owned. Record the chosen file and verify that it remains effective. Later appearance of an override is `shadowed` drift, not a reason to edit multiple files automatically.

Inspect applicable project instructions, `model_instructions_file` and instruction-size limits for known shadowing/truncation; do not change them or hooks. If the effective instruction path cannot be established, report `unknown` and the concrete next check. A config write reports `configured`; a new session and observed prose are required for behavioral verification. Machine-readable use remains protected by the template and host format contracts; no prompt can provide a renderer-level guarantee.

### Claude Code

Create an owned `stark-bionic-reading.md` style in the selected personal `output-styles` directory. Include `keep-coding-instructions: true`; never set `force-for-plugin: true`. Respect `CLAUDE_CONFIG_DIR` for user paths; inspect project/managed settings only to diagnose selection precedence.

Modify only `outputStyle` in the selected settings document, using a formatting-preserving JSON editor. If a non-default style is active and is not owned by this feature, return `style-conflict` with the current name and the exact proposed replacement. Resolve that specific choice using existing user intent or a targeted question; do not silently discard another style, concatenate arbitrary system prompts or invent multi-style support. Manual additive instructions can be offered without claiming an automatic supported route.

Record whether the original key was absent and its prior value. On uninstall, restore it only if the current value still matches this feature's installed selection. Preserve later user changes and report project/managed overrides. New style files require a new session; ordinary subagents are not automatically covered by the parent's output style.

### OpenCode

Write one owned prompt file under the resolved personal configuration root, and add its absolute path exactly once to the effective user configuration's `instructions` array. Preserve JSONC comments, unknown keys and unrelated array entries. If both `.json` and `.jsonc` files exist, resolve the documented version-specific precedence; ambiguity is a conflict, not a guess. Project configuration is read-only diagnostic context.

Do not create a global `AGENTS.md`, because doing so can suppress the user's existing Claude guidance fallback. Preserve existing `CLAUDE.md` discovery and all instruction entries. For uninstall, remove only the owned array element and the unmodified owned prompt file. Config-root environment variables vary across OpenCode generations; an override must be verified for the installed version or supplied as an explicit target path with the precedence caveat reported.

### ChatGPT Web through the Focus plugin

When the installed Focus plugin exposes this skill, apply the packaged prompt asset in the current conversation. This conversational preference route requires no Node runtime, package download, local executor, MCP call or configuration-directory write. The plugin additionally includes the parent-owned Reader MCP service from its first release. An explicit selected-text request uses that separate Reader tool route; it does not implicitly enable conversational emphasis, change a local installation or run the four workflows below. The plugin, Reader and skill admission/packaging contracts belong to the [Focus specification](focus-plugin-spec.md); the feature name and npm package remain `bionic-reading` and `@stark-ai/bionic-reading`.

The four workflows retain explicit, host-appropriate meanings:

| Workflow    | ChatGPT conversation behavior                                                                                                        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `setup`     | Enable prefix emphasis in subsequent ordinary prose in this conversation and show a small preview.                                   |
| `update`    | Change the active formatting options when requested; distinguish this from updating the installed plugin package.                    |
| `doctor`    | Explain the currently requested mode and exclusions, and provide an observed sample; do not claim access to hidden account settings. |
| `uninstall` | Disable this feature's instruction override in this conversation; clearly distinguish that from uninstalling the whole plugin.       |

Plugin package updates/uninstallation use the host's supported plugin-management surface when separately requested. A request to disable Bionic Reading must not remove Focus or another skill. Preserve unrelated user preferences when the conversational override ends. An explicit request to turn Bionic Reading off overrides earlier requests for emphasis; disabling Focus-mode alone does not implicitly disable this independently selected feature.

Installation makes the skill available; explicit invocation or a matching request activates it. A preference can be followed while present in the conversation context, but no guarantee is made for all future chats, compaction, other devices or account-global settings. If scope is uncertain, report it and ask only the smallest relevant question. Do not silently save a memory or infer a personal diagnosis. Focus-mode and Bionic preferences compose using the parent contract, with explicit per-turn detail/plain-output requests taking precedence.

Report conversational completion in plain language: active/disabled/uncertain, current-conversation scope, selected options and whether a preview was observed. Do not emit the local installer's `configured`/`removed` receipt for this route or add `chatgpt` to its `AgentId` union. The CLI remains scoped to filesystem-manageable hosts. The old manual handoff applies when the plugin/skill is unavailable or the user is configuring another machine.

### Manual fallback

Return the generated template plus precise instructions for the observed host surface. Report `manual-required`, with no claim that application settings changed. Unknown clients do not receive speculative file edits. A manual prompt can be displayed without installing the runtime or accessing a package registry.

## 10. Installer interfaces and commands

Keep planning independent from mutation. Once the executable is running, `doctor` and `--dry-run` perform no installation, writes, configuration migrations or model calls. Diagnostic package/version commands must be checked for their own side effects. An external package runner may populate its own cache before starting this program; use an already-installed executable or the skill's offline instructions for a strictly read-only diagnostic, and disclose any separate authorized bootstrap.

### Version selection and command normalization

The executing package's own version and bundled assets are authoritative. The skill chooses an exact qualified release and invokes that release's CLI for both setup and update. An old installer must never claim to apply a newer prompt template merely because it received a version string. There is no self-updater or arbitrary remote-template fetch. `--version` retains its conventional informational meaning: print this executable's version and exit.

| Command          | Required normalization before planning                                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New `setup`      | Require a qualified host/version; use default options unless explicitly overridden; select the best qualified strategy.                                                                                                                             |
| Existing `setup` | Preserve recorded preferences and strategy unless explicitly overridden; reconcile an unchanged owned installation; never adopt drift silently.                                                                                                     |
| `update`         | Require existing ownership and a compatible target; preserve preferences/strategy unless explicitly overridden; apply the executing release's assets and migrations. An absent installation returns `not-installed` with exit 3 and a setup action. |
| `doctor`         | Read the selected profile and ownership record; a missing host binary/version is diagnostic information, not a reason to invent a target version.                                                                                                   |
| `uninstall`      | Require only a safely resolved profile and readable ownership state; no selected new version, formatting options or host executable is required for file cleanup.                                                                                   |
| `prompt`         | Generate the canonical template with explicit/default formatting options; no target or installation is required.                                                                                                                                    |

Schema 1 is the initial state format. Setup/update must refuse unknown newer state schemas and unintended runtime downgrades; neither may reinterpret ownership data speculatively. A future release that changes the schema must ship an explicit migration with old/new fixtures and preserve the original snapshot until commit. Doctor can report an unsupported schema; uninstall may remove only ownership entries it understands, otherwise report a conflict. This v1 contract does not need a generic migration framework.

```typescript
type AgentId = "pi" | "codex" | "claude-code" | "opencode";
type Workflow = "setup" | "update" | "doctor" | "uninstall";
type Strategy = "renderer" | "prompt" | "manual";
type FormattingOptions = Pick<BionicOptions, "prefixRatio" | "minWordLength">;

interface Target {
  agent: AgentId;
  version: string | null;
  configRoot: string;
  scope: "user";
  evidence: string[];
}

type PlanRequest =
  | {
      workflow: "setup" | "update";
      target: Target;
      requestedStrategy?: "auto" | "renderer" | "prompt";
      optionOverrides?: Partial<FormattingOptions>;
    }
  | { workflow: "uninstall"; target: Target };

interface InstallationPlan {
  schemaVersion: 1;
  planId: string;
  target: Target;
  runtimeVersion: string;
  strategy: Strategy;
  effectiveOptions: FormattingOptions | null;
  changes: PlannedChange[];
  conflicts: Conflict[];
  requiresReload: boolean;
}

interface PreparedInstallation {
  publicPlan: InstallationPlan;
  request: PlanRequest;
  // Private exact edits, argument vectors, ownership predicates and state updates.
  execution: PreparedOperation[];
}

interface PlannedChange {
  kind: "owned-file" | "markdown-block" | "json-value" | "json-array-entry" | "pi-package";
  target: string;
  beforeDigest: string | null;
  afterDigest: string | null;
  preview: string;
}

interface Conflict {
  code: string;
  target: string;
  message: string;
}

function planInstallation(request: PlanRequest): Promise<PreparedInstallation>;
function applyInstallation(plan: PreparedInstallation): Promise<OperationReceipt>;
function inspectInstallation(target: Target): Promise<OperationReceipt>;
```

`planInstallation` is read-only and records preconditions. Normalize defaults and recorded options exactly once; retain the resulting options in the public plan and private edits. `PreparedOperation` is an internal discriminated union for exact file bytes, source-span edits, JSON property/array edits, native package argument vectors and ownership-state updates. Each variant contains its observed precondition and compensation data. It is defined in `src/install/types.ts`; it is not a public package export or arbitrary shell-command API.

`applyInstallation` checks the same immutable plan and its preconditions under the relevant locks immediately before mutation; a stale plan is rejected. Public previews show the exact owned instruction block/style or narrow setting change and native command arguments, excluding unrelated config and secrets. Hashes alone are not a reviewable change. The public plan cannot be replayed as executable input. Private prepared data stays within the invocation; do not invent a persistent approval-token service.

The CLI provides `setup`, `update`, `doctor`, `uninstall` and `prompt`. Target commands accept `--agent`, `--scope user`, `--config-root` and `--json`. Setup/update additionally accept `--strategy`, `--prefix-ratio`, `--min-word-length` and `--dry-run`; uninstall accepts `--dry-run`. Prompt accepts formatting flags and `--json`. Reject irrelevant/conflicting arguments with exit 2; `--scope project` is a recognized but unsupported request with exit 3 and no writes. Setup always enables the persistent installation; persistent disable/removal uses `uninstall`. `enabled` is the renderer's effective state, not another persistent CLI toggle. Prompt is an implementation utility, not a fifth skill workflow.

A skill invocation passes the resolved agent explicitly. A standalone command without a reliable target returns `target-required`; it must not guess from the first binary found. An explicitly requested unsupported strategy returns `manual-required` with an `unsupported-strategy` conflict and exit 3, without automatic downgrade. For a new installation, `auto` selects a qualified renderer, then a qualified prompt adapter, then manual instructions. For an existing installation, an omitted strategy preserves the owned route; explicit strategy switching is a reviewed replacement plan.

Example command shapes below are proposed interfaces, not instructions for an already-published package. `${VERSION}` denotes an actual exact version selected from release-specific qualification metadata. The first and fourth examples intentionally execute that version rather than passing it to an older binary:

```bash
pnpm dlx "@stark-ai/bionic-reading@${VERSION}" setup --agent codex --scope user --dry-run
pnpm dlx "@stark-ai/bionic-reading@${VERSION}" setup --agent codex --scope user
bionic-reading doctor --agent codex --scope user --json
pnpm dlx "@stark-ai/bionic-reading@${VERSION}" update --agent pi --scope user
bionic-reading uninstall --agent opencode --scope user --dry-run
bionic-reading prompt --prefix-ratio 0.5 --min-word-length 3
```

The CLI must work after standard installation or an exact-version package runner. Release-specific skill bootstrap instructions pin one actually published version and its matching compatibility record. `update` may discover stable candidates through the user's configured registry, then inspect the candidate's compatibility metadata before running it; do not execute an uninspected floating `latest`. Respect registry/package-manager policy and avoid pipe-to-shell downloads. A missing runtime yields an actionable setup requirement; it does not silently install a system runtime. An explicitly supplied local build is allowed for development and must be labeled unqualified.

## 11. State, edits and recovery

Keep state inside the selected personal configuration root at `stark-ai/bionic-reading/installations/<target-id>.json`. Derive `target-id` as SHA-256 of the UTF-8 JSON serialization of `[agent, canonicalConfigRoot, "user"]`. Resolve existing symlinks and the nearest existing parent of a new path using OS-native semantics; do not case-fold paths on case-sensitive filesystems. Profile aliases that resolve to the same root share one record. Pi's extension options remain at its package-owned file from section 8.

The state schema records schema version, installer/package version, target identity, chosen strategy, owned path/section/key declarations, before/after hashes, exact Pi source when relevant, prior scalar values needed for restoration, options and operation status. It stores no conversation content, tokens, unrelated config dumps or remote telemetry identifiers. Canonical Markdown markers and absolute instruction paths have one owner; duplicate or ambiguously owned entries are conflicts.

Core invariants:

1. Repeating setup with the same effective target/version/options is a no-op, including no timestamp-only state rewrite.
2. Before changing an owned region, match its recorded value/hash. Manual modifications within owned regions are drift and require a concrete reconciliation choice.
3. Preserve unrelated bytes/JSONC comments/array items, file mode and line-ending style. Use temporary files and atomic replacement for individual file writes where supported. Parse JSON/JSONC before editing; reject duplicate keys, invalid syntax and a non-array `instructions` value rather than normalize them silently.
4. Take a narrowly scoped local recovery copy before replacing an existing configuration file. Store it privately outside the Git payload, exclude it from receipts, and remove it after successful completion unless needed for recovery.
5. Serialize mutations affecting the same canonical files, including the state record, with locks acquired in sorted path order. Use one private per-user lock directory under the OS temporary directory, keyed by canonical target path; disjoint profiles need no shared transaction. A lock conflict returns a bounded retry action; never delete an unproven stale lock. Re-read preconditions because locks do not prevent external editors.
6. Preflight every planned path before the first write. Detect symlinks, read-only/managed files and cross-profile targets. Follow a symlink only when its resolved target belongs to the selected authorized profile; otherwise return a concrete path conflict. Do not prohibit a valid user-selected dotfile-managed profile merely because it uses a symlink.
7. Write a small pending-operation journal before mutation. On partial failure, restore only changes whose current state still equals this operation's written state. Preserve external edits and report unrecovered residue. An interrupted journal blocks later mutations until the recorded steps are reconciled. Doctor shows the exact remaining effects and a manual recovery plan; there is no implicit force/recovery command in v1. The skill may carry out specifically authorized manual recovery, then rerun doctor before ordinary setup.
8. Native package-manager operations are not a filesystem-wide transaction. Reconcile observed declarations after each step; use compensating remove/reinstall operations only for the exact owned package. Never restore an entire settings file over unrelated changes. Invoke commands with argument arrays and the selected profile, never interpolated shell text.
9. Missing/corrupt ownership state does not authorize deleting or adopting similarly named user content. Doctor reports the conflict; automatic adoption/force overwrite is outside v1. Provide a narrow manual reconciliation plan and rerun setup only after the conflict is resolved. If neither a state record nor candidate artifacts exist, report ordinary absence.
10. Uninstall deletes an owned file only if unchanged. For owned blocks/keys/array entries, remove or restore just the recorded region. Keep nonempty directories and user-modified files. Preserve later user-selected Claude styles. Remove empty owned state directories only after complete removal.

When Pi's executable is missing, uninstall can still remove unchanged owned options and known file additions, but must not emulate undocumented package-manager state changes. Retain the ownership record for any remaining package declaration, return `partial` with exit 5, and give the exact native removal step for when Pi is available. If no package declaration remains, successful file cleanup may return `removed`. Partial cleanup must never be reported as complete removal.

Use supported OS-native path handling. The fixture matrix includes Linux, macOS, Windows and WSL; treat Windows and WSL as distinct homes/profiles. Fixture support is distinct from observed native-host support; native qualification must not be inferred from path unit tests.

## 12. Receipts and observable completion

Every command with `--json` returns one structured result; progress and diagnostics go to stderr. Do not mix prose into JSON. Invalid command input also has a defined JSON result when `--json` was requested.

```typescript
interface OperationReceipt {
  schemaVersion: 1;
  operation: Workflow;
  target: Target;
  strategy: Strategy;
  runtimeVersion: string;
  installationVersion: string | null;
  status:
    | "planned"
    | "configured"
    | "unchanged"
    | "removed"
    | "not-installed"
    | "manual-required"
    | "conflict"
    | "partial"
    | "failed";
  verification: {
    artifact: "pass" | "fail" | "not-run";
    effectiveConfig: "pass" | "shadowed" | "unknown" | "not-run";
    hostLoad: "pass" | "fail" | "not-run";
    observedOutput: "pass" | "fail" | "not-run";
  };
  plan?: InstallationPlan;
  changedPaths: string[];
  conflicts: Conflict[];
  nextActions: string[];
}

interface UnresolvedReceipt {
  schemaVersion: 1;
  operation: Workflow;
  target: null;
  requestedAgent: string | null;
  status: "target-required" | "manual-required";
  strategy: "manual";
  changedPaths: [];
  conflicts: Conflict[];
  nextActions: string[];
}

interface PromptResult {
  schemaVersion: 1;
  operation: "prompt";
  prompt: string;
  options: FormattingOptions;
}

interface InputErrorResult {
  schemaVersion: 1;
  operation: string | null;
  status: "invalid-input";
  message: string;
  nextActions: string[];
}

type CommandResult = OperationReceipt | UnresolvedReceipt | PromptResult | InputErrorResult;
```

Use `UnresolvedReceipt` when no supported target can be resolved, including Cursor or unavailable-skill/remote-desktop ChatGPT handoffs; do not fabricate an agent, version or config root. `prompt --json` returns `PromptResult`. For a successful dry-run, return `planned` with the full public `plan` and `changedPaths: []`; a conflicting dry-run returns `conflict` with the same reviewable plan. Every actual mutation, including state changes, appears in `changedPaths`. `runtimeVersion` identifies the executable; `installationVersion` is the observed owned version after the operation, or null when absent.

The CLI reports artifact/configuration evidence it can actually establish. In v1, `hostLoad` and `observedOutput` normally remain `not-run`; a supported fresh native probe may establish host loading. An observed prose response belongs to the skill's completion report and native qualification record, not an invented CLI `verified` status. Never copy compatibility-manifest or stale installation evidence into fresh verification fields. `unchanged` describes mutation outcome, not behavioral verification. Doctor may cite historical evidence separately with date/revision and must label it historical.

Uninstall reports `removed` when all owned installation artifacts are gone; running clients may still need reload/restart to stop using cached instructions. `partial` means some intended cleanup/recovery effects remain and must retain the necessary ownership evidence.

| Exit | Meaning                                                                                                                                                        |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0`  | Requested operation/plan completed. Setup/update may still require reload and observation. Doctor/uninstall of an absent installation returns `not-installed`. |
| `2`  | Invalid arguments or option values.                                                                                                                            |
| `3`  | Target selection, unsupported scope/strategy/version, manual handoff, or update without an installation. No mutation.                                          |
| `4`  | Ownership, stale-plan, state-schema, downgrade or known precedence conflict. No unapproved reconciliation.                                                     |
| `5`  | Operational failure or partial cleanup/recovery; report the actual effects and remaining steps.                                                                |

For deterministic host shadowing detected before setup/update, return a conflict before writes. A precedence layer that cannot be inspected is `unknown`, with that limit disclosed in the plan/result; do not claim effective activation. A diagnosis of a broken expected installation uses the relevant conflict/failure code.

Human output names the target and strategy, changes, observed evidence level and the next action. Do not expose unrelated configuration, private path contents or secret values in examples, eval fixtures, telemetry or public issue reports. Local receipts may contain necessary local target paths but must be redacted before publication.

## 13. Acceptance criteria and validation

| ID    | Acceptance criterion                                                                                                                                        | Required evidence                                                                                         |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| BR-01 | A clear setup request routes to the current verified host; an explicit different target is honored. Ambiguity does not configure multiple clients.          | Skill activation cases and target resolver fixtures.                                                      |
| BR-02 | Cloud/local boundary, personal profiles and config overrides resolve correctly; project writes are rejected and project shadowing is diagnosed.             | Remote-shell, alias-profile, symlink, Windows/WSL, non-default-root and unsupported-scope fixtures.       |
| BR-03 | Default word splitting and grapheme preservation match section 7 exactly.                                                                                   | Golden fixtures, combining-mark/emoji cases and visible-text equality.                                    |
| BR-04 | Code, links, math, markup, technical tokens and existing emphasis survive without corruption or nested formatting.                                          | Markdown AST/source-span fixtures; repeated-transform tests.                                              |
| BR-05 | Every streaming prefix is byte-identical; completed messages preserve visible text and meet the final-render budget.                                        | All-prefix identity fixtures, incomplete syntax cases and recorded benchmarks.                            |
| BR-06 | Pi transforms only assistant UI prose while session data/model context and machine outputs remain original.                                                 | Released-host integration capture plus transcript/model-request/export comparisons.                       |
| BR-07 | Resume, resize, multiple live blocks, another transformer and session toggling work without content/state leakage.                                          | Pi integration fixtures and native observation.                                                           |
| BR-08 | Repeated setup is a no-op; the selected release's own CLI updates only owned assets and preserves omitted preferences, strategy and unrelated package pins. | Two-version template/migration fixtures, omitted/explicit-option cases and package-declaration snapshots. |
| BR-09 | Codex effective override, Claude prior style and OpenCode Claude fallback are preserved or reported as conflicts.                                           | Host-specific precedence fixtures and fresh-session observations.                                         |
| BR-10 | Dry-run/doctor write nothing; stale plans, concurrent edits, malformed JSONC and corrupt state fail without unrelated changes.                              | Filesystem mutation assertions and fault injection at each apply step.                                    |
| BR-11 | Removal preserves user edits and other packages, works without a host executable where file cleanup is safe, and reports remaining native-package residue.  | Setup/edit/uninstall, missing-host and partial-failure recovery evidence.                                 |
| BR-12 | Prompt routes protect exact output, tool arguments, structured output and file contents to the extent observed; limitations are disclosed.                  | Representative observed prompts across the chosen hosts/models, with failures reported.                   |
| BR-13 | Standalone skill discovery and packed-package installation work without the repository, private paths or dev dependencies.                                  | Clean-directory discovery, tarball import/CLI/native install smoke.                                       |
| BR-14 | Catalog and npm version ownership are independent; package-only changes do not mutate root release identity.                                                | Release preparation fixtures/dry-run and archive membership regression checks.                            |
| BR-15 | JSON results expose reviewable dry-run plans, actual effects and evidence levels; unknown, historical, partial and reload-pending states remain truthful.   | JSON schema/exit-code tests, invalid-input results and human output review.                               |

Meaningful package tests belong beside the implementation. Avoid tests that merely assert source strings or duplicate implementation logic. Snapshot source/visible output and actual file effects, use synthetic homes and stub package-manager processes, and include negative cases. Native validation must use disposable profiles and no production credentials.

Proposed package scripts are `test`, `typecheck`, `build`, `test:pack` and `bench`. Proposed repository integration is `validate:bionic-reading`, which runs the owning package contract and skill evals. These names are future interfaces and do not exist because the spec names them.

The implementation must supply these commands before claiming completion:

```bash
pnpm --filter @stark-ai/bionic-reading test
pnpm --filter @stark-ai/bionic-reading typecheck
pnpm --filter @stark-ai/bionic-reading build
pnpm --filter @stark-ai/bionic-reading test:pack
pnpm --filter @stark-ai/bionic-reading bench
pnpm run validate:bionic-reading
```

Use existing `format:check`, `lint`, `validate:adrs` and shared quality gates for changed owning boundaries. Add `validate:projections`, archive/discovery/install smoke and release proof only when their contracts change or a required release gate applies. The spec PR itself requires documentation formatting, link/index consistency and ADR validation; it does not justify runtime test claims. Hosted Validate remains the repository's mandatory PR check.

### User-visible verification and handoff

For CLI-managed installations, after setup the skill reports the exact personal profile, strategy, applied version, changed paths and required reload/new-session action. Ask the host for an ordinary explanatory paragraph containing the words “Reading helps us focus.” plus a separate fenced code example. In Pi, the paragraph stays plain while streaming and gains prefix emphasis on completion; code stays unchanged. For prompt adapters, record the actual prose/code behavior and identify the tested model rather than promise universal compliance.

Then request exact plain text and a small JSON result to exercise the exclusion contract. Pi qualification additionally compares saved session/export/model-request source with the original. Run doctor to establish configuration state separately from that observation. After uninstalling a local integration, reload or start a fresh session and confirm that owned settings are absent and any prior Claude style is restored unless the user changed it. Report any remaining manual action; do not mark a reload-pending session as already deactivated.

For the ChatGPT conversation route, invoke the packaged skill, observe a prose/exact-output preview, change its options and turn it off in the same conversation. Confirm that Focus remains installed and that no desktop or account-global setting was claimed. A new conversation is a separate activation check, not proof of persistent preferences. Record the result in the parent Focus acceptance evidence.

## 14. Packaging, versioning and rollout

Start the runtime at `0.1.0` only when implementation and evidence justify that release. The name is proposed; package-scope availability and publication rights must be verified before an executable installation command is advertised. The skill remains in the incubator with `metadata.internal: true` until explicit public admission. The current request publishes the specification, not the skill or npm package.

Each runtime release packages compiled ESM, declarations, the exact prompt template, compatibility metadata, README and license notices. Exclude tests, private eval evidence, user state and development configuration. Pin dependency resolution in the repository lockfile; any bundled dependencies require their licenses and reproducible-build evidence. Do not bundle Pi host packages.

Use a package-specific preparation script and protected publication workflow with tags `bionic-reading-vX.Y.Z` and a package-local changelog. The preparation script accepts an explicit version, validates the selected source revision and qualification evidence, and produces only package release changes. Update the skill's exact runtime reference separately after the package is published and verified; a package-only preparation must not silently release the catalog. Its dry-run produces a reviewable diff. Keep root `release-please-config.json`, the root version manifest, catalog tags, profiles, release subject and publication state machine unchanged. Regression tests must prove a package-only release does not enter the root catalog forward-release path. Integrating this package with root Release Please is deferred unless a later reviewed requirement justifies it.

Package preparation and npm publication are distinct. The package workflow verifies component tag, package version, source commit, packed-artifact digest and qualification record before its protected publication step. Record the final tarball digest in the external release receipt, never inside the tarball whose digest it describes. Verify actual npm scope rights and the supported authentication mechanism at implementation time; do not hardcode a credential scheme or bypass repository protections. No automatic npm publish runs on ordinary PRs.

The compatibility manifest and skill bootstrap reference exact qualified runtime versions. An update first resolves an authorized stable candidate, compares its compatibility and the existing installation state, then executes that exact candidate's installer as specified in section 10. It must not update the agent application, every extension, unrelated dependencies, the catalog root version or system runtimes.

On public skill promotion, move the canonical candidate to `skills/productivity/bionic-reading/`, remove the internal marker, add OpenAI metadata where applicable, register the new public productivity category as required, update existing catalog/eval/manifests and regenerate selected plugin projections. Focus membership and its independent generated artifact follow the parent specification; adding this feature does not automatically add it to the existing Developer products. Generated copies must be byte-identical; do not hand-edit them. The Focus artifact includes its required remote MCP configuration from the first release; any Reader UI assets follow the parent packaging contract. The service deploys separately and consumes a pinned formatter build. Do not embed the npm runtime or server bundle in the ChatGPT plugin archive, change existing skills-only product payloads, or modify existing product identities without a separate reviewed distribution change.

Rollout order for local integrations is: core and installer fixtures; Pi/Codex disposable-profile qualification; Claude/OpenCode qualification; packed-package clean install and scoped release tests; explicit package release; explicit public skill admission and selected bundle integration. The parent Reader implementation may consume the qualified pure core in parallel with local-host work and follows its own service/UI qualification and first-publication gates. Every stage may be reviewed independently while preserving the same interfaces.

## 15. ADR gate, risks and completion

ADR-0081 is proposed and unlocked. It records the new skill/runtime ownership and independent release boundary. Maintainer acceptance during normal review resolves that gate; the specification does not require another architecture discovery phase. The number is the next contiguous ID on this PR's main baseline. Another open PR also proposes the next ID; if it merges first, renumber this still-proposed triplet and the consecutive Focus decision together, including all references, before merge. Never renumber an accepted record or import an unmerged policy merely to fill a numbering gap.

Existing decisions remain authoritative:

| Decision                                                                                                                                                                                                                                                                                                  | Governs                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| [ADR-0021](../adrs/0021-place-portable-skills-in-workflow-categories.short.md) ([Long, canonical](../adrs/0021-place-portable-skills-in-workflow-categories.long.md) · [Guide](../adrs/0021-place-portable-skills-in-workflow-categories.guide.md))                                                       | Portable skill placement              |
| [ADR-0035](../adrs/0035-use-stable-native-typescript-with-a-compatibility-lane.short.md) ([Long, canonical](../adrs/0035-use-stable-native-typescript-with-a-compatibility-lane.long.md) · [Guide](../adrs/0035-use-stable-native-typescript-with-a-compatibility-lane.guide.md))                         | TypeScript compiler                   |
| [ADR-0041](../adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.short.md) ([Long, canonical](../adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.long.md) · [Guide](../adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.guide.md)) | Validation scope                      |
| [ADR-0055](../adrs/0055-use-pnpm-for-package-management-and-bun-for-execution.short.md) ([Long, canonical](../adrs/0055-use-pnpm-for-package-management-and-bun-for-execution.long.md) · [Guide](../adrs/0055-use-pnpm-for-package-management-and-bun-for-execution.guide.md))                            | Package manager and runtime ownership |
| [ADR-0060](../adrs/0060-allow-intent-bound-workflow-disclosure.short.md) ([Long, canonical](../adrs/0060-allow-intent-bound-workflow-disclosure.long.md) · [Guide](../adrs/0060-allow-intent-bound-workflow-disclosure.guide.md))                                                                         | Finite skill workflows                |
| [ADR-0065](../adrs/0065-allow-explicit-direct-public-skill-releases.short.md) ([Long, canonical](../adrs/0065-allow-explicit-direct-public-skill-releases.long.md) · [Guide](../adrs/0065-allow-explicit-direct-public-skill-releases.guide.md))                                                          | Public admission                      |
| [ADR-0076](../adrs/0076-publish-selected-openai-profiles-in-parallel.short.md) ([Long, canonical](../adrs/0076-publish-selected-openai-profiles-in-parallel.long.md) · [Guide](../adrs/0076-publish-selected-openai-profiles-in-parallel.guide.md))                                                       | Distribution profile ownership        |
| [ADR-0077](../adrs/0077-protect-multi-profile-release-subjects-and-publication.short.md) ([Long, canonical](../adrs/0077-protect-multi-profile-release-subjects-and-publication.long.md) · [Guide](../adrs/0077-protect-multi-profile-release-subjects-and-publication.guide.md))                         | Protected catalog publication         |
| [ADR-0080](../adrs/0080-consume-shared-code-quality-policy.short.md) ([Long, canonical](../adrs/0080-consume-shared-code-quality-policy.long.md) · [Guide](../adrs/0080-consume-shared-code-quality-policy.guide.md))                                                                                     | Shared quality policy                 |

Rebase against accepted successors if pending quality work merges first; do not invent a local policy fork.

| Risk                                                       | Mitigation and honest limit                                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Upstream APIs and config precedence evolve.                | Qualify named versions, retain primary sources, inspect actual target and return manual/unsupported results for unverified contracts. |
| A renderer damages source syntax or streaming layout.      | Original streaming text, final-response source-span edits, protected constructs, size budget and unchanged-text fallback.             |
| Prompt compliance varies by model and task.                | Label prompt routes as best effort, preserve exact-output instructions and record observations per tested model/host.                 |
| Installation changes existing instruction/style behavior.  | Targeted edits, precedence tests, ownership state, specific style conflicts and conditional restoration.                              |
| A monorepo package accidentally affects catalog releases.  | Separate release identity, regression fixtures for root automation and unchanged profile assets.                                      |
| Personal output preferences leak into committed artifacts. | Template exclusions, artifact-output evals and no project-scope writes in v1.                                                         |

Implementation is done when all acceptance criteria for the advertised support set have current evidence, package/skill clean installation works, uninstall and recovery preserve user changes, the support matrix distinguishes unqualified hosts, and documentation supplies a usable handoff. Advertising ChatGPT Web additionally requires the Focus plugin acceptance evidence; local CLI tests cannot substitute for that observation. This spec is done when its proposed decisions, interfaces, limits and implementation steps are reviewable in a documentation PR with passing relevant checks. No unresolved design point is to be disguised as an already implemented capability.
