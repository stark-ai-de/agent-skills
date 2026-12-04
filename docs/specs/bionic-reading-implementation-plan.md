# Bionic Reading Implementation Plan

> For agentic workers: implement the tasks below in dependency order with an independent review of each completed boundary. If the planning plugin is available and the maintainer selects it, use `superpowers:subagent-driven-development` or `superpowers:executing-plans`; an equivalent native workflow is sufficient. The shipped skill and runtime do not depend on these planning tools.

**Goal:** Enable Bionic Reading through one portable setup skill and a separately versioned runtime with supported host integrations.

**Architecture:** The skill delegates deterministic work to `@stark-ai-de/bionic-reading`. The package contains a pure Markdown transform, a native Pi extension, targeted prompt adapters and an ownership-aware installer. The Focus Reader MCP service consumes that same public transform; its UI, transport and deployment follow the parent specification. One repository holds the sources; runtime, plugin and catalog release identities remain distinct.

**Tech stack:** Existing pnpm workspace and TypeScript 7 build lane on Node.js 24.18.0 or later; ES2022 ESM compatible with Node.js 22.19.0 or later; Node's built-in test runner; public Pi extension API; unified 11.0.5, remark-parse 11.0.0, remark-gfm 4.0.1, remark-math 6.0.0 and remark-frontmatter 5.0.0; jsonc-parser 3.3.1 for narrow JSON/JSONC edits. Use the existing shared quality policy.

**Spec:** [Bionic Reading specification](bionic-reading-spec.md), a feature of the independently distributed [Focus plugin](focus-plugin-spec.md). The parent owns plugin composition, packaging, its first-release Reader/MCP service and ChatGPT Web qualification; this plan owns the shared formatter and local installer. [ADR-0081](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) ([Long, canonical](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · [Guide](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)) is Accepted. The maintainer approved this implementation plan on 2026-12-02. Public release and personal installation require separate authorization.

Verify that router auto/manual/off/reset and Ponytail selections leave Bionic state untouched. Apply emphasis once to eligible prose after routing. Reader controls affect only the open view. The [parent routing matrix](focus-plugin-spec.md#3-adaptive-output-routing) owns cross-axis fixtures.

## Global constraints

- Defaults: `enabled: true`, `prefixRatio: 0.5`, `minWordLength: 3`.
- Ratio range: 0.1–0.9 inclusive; integer minimum word length of at least two.
- Maximum transformed Markdown size: 256 KiB measured as UTF-8 bytes.
- Initial Pi qualification target: v1.7.0 at `fb0fe823539f6d04850f6e34748c01f01f212e1f`; explicit assistant filtering has a feature floor of v1.5.1.
- Consumer runtime floor: Node.js 22.19.0; test the packed package there and on the repository's Node.js 24.18.0-or-later development lane without downgrading TypeScript.
- Preserve source bytes outside inserted emphasis; disabled and streaming rendering are byte-identical. Format completed responses only.
- Native Pi rendering never changes model context or stored session messages. Prompt routes disclose their different behavior; the parent Reader receives only explicitly selected input through its separate tool route.
- `setup`, `update`, `doctor`, `uninstall` are the complete skill workflow inventory.
- Personal profiles are the only v1 filesystem-installation scope. The Focus plugin adds current-conversation ChatGPT activation without local execution and a separate Reader MCP tool route. Reader use does not run installation workflows or enable conversation preferences. Diagnose project overrides without writing project files; other-machine targets require explicit intent.
- Run the exact selected package release for setup/update; its executable and bundled assets determine the installed version. `--version` only prints program version.
- Omitted setup/update options preserve recorded preferences. Uninstall must resolve owned files without a current host executable or version.
- No prototype patches, response-rewriting lifecycle hooks, speculative client settings or automatic updates of other software.
- No public runtime/package/skill claim before its corresponding qualification/admission evidence.

## Review focus

The following input classes require explicit tests in their owning tasks:

1. A cloud shell has a plausible client config folder that is not the user's desktop profile: return a target handoff rather than claim activation.
2. Markdown changes interpretation during streaming or already contains a bold prefix: return original streaming input and avoid suffix reformatting after completion.
3. Another editor changes a config file after planning or during compensation: preserve that edit and report a conflict.
4. Existing user instructions/styles are shadowed by a new file or replaced by a global preference: preserve precedence or request the actual conflicting choice.
5. A package-only release enters root catalog automation: keep catalog tags, manifests, profile subjects and publication ownership unchanged.
6. An update runs stale templates, or removal requires a deleted host binary: execute the selected release and separate installation qualification from ownership-based cleanup.

## Task 1: Deliver the pure Markdown package

**Files:** create `packages/bionic-reading/package.json`, `tsconfig.json`, `src/core/options.ts`, `src/core/words.ts`, `src/core/markdown.ts`, `src/index.ts`, `test/core.test.ts` and `test/fixtures/markdown/`; modify the existing workspace registration and lockfile only when execution is authorized.

**Consumes:** specification sections 4 and 7; repository compiler/runtime/quality configuration.

**Produces:** the exact `BionicOptions`, `RenderContext`, `TransformResult` and `transformMarkdown(markdown, options, context)` public contract from the spec; a packed ESM export independent of Pi. This is the dependency boundary for the parent Reader service, which supplies `{ isStreaming: false }` for completed selected input and reuses the same fixtures, options and preservation contract. The Reader may be implemented after this task without waiting for unrelated local-host adapters; it must not fork the transform or bootstrap npm inside ChatGPT.

- [ ] Add failing golden fixtures asserting `Reading helps us focus.` becomes `**Read**ing **hel**ps us **foc**us.` with the defaults, short words remain plain, and disabled input is identical.
- [ ] Add preservation fixtures for every construct in section 7, combining marks, emoji, paths, flags, identifiers, entities, escaped text and repeated application to a partially bold word.
- [ ] Integrate the selected unified/remark parser stack in parse-only mode; validate UTF-16 source offsets against Pi, GFM, math and YAML/TOML frontmatter fixtures. Record exact dependencies and licenses.
- [ ] Implement fixed-locale Unicode word/grapheme segmentation and source-span edits. Require raw-leaf equality, protect fragments adjacent to formatted nodes, and preserve blocks containing inline HTML or unsupported syntax.
- [ ] Reparse each changed candidate, validate generated strong nodes, unwrap only those nodes and compare the normalized tree with the original. Assert structural differences return unchanged input; include delimiter-interaction and unsupported math fixtures.
- [ ] Add all-prefix streaming fixtures for incomplete fences, backticks, links, references and math; assert byte identity for every streaming prefix and the expected transform only after completion.
- [ ] Add size-limit and invalid-option tests, then benchmark 10 KiB and 100 KiB fixtures. Record the machine/runtime; assess the spec's proposed latency budgets.
- [ ] Provide package `test`, `typecheck`, `build`, `test:pack` and `bench` scripts. Run them; the packed core import must work without the repository or a Pi runtime installed.

**Acceptance:** BR-03, BR-04, BR-05 and the core portion of BR-13. Do not introduce a cache unless the benchmark establishes a concrete need.

## Task 2: Deliver target resolution and transactional installation primitives

**Files:** create `src/install/types.ts`, `src/install/plan.ts`, `src/install/apply.ts`, `src/install/state.ts`, `src/install/edits.ts`, `src/hosts/resolve.ts`, `test/install.test.ts` and synthetic-home fixtures in the package.

**Consumes:** the options contract from Task 1 and specification sections 5, 6, 10–12.

**Produces:** `Target`, the command-specific `PlanRequest` union, `InstallationPlan`, process-local `PreparedInstallation` and its typed `PreparedOperation` variants, `PlannedChange`, `Conflict`, `OperationReceipt`, `planInstallation`, `applyInstallation` and `inspectInstallation` with the spec's field names, status semantics and preconditions. Host adapters populate executable plans through this boundary; public previews show the exact owned changes without unrelated configuration.

- [ ] Add read-only resolver tests for explicit targets, trusted host context, multiple binaries, absent evidence, remote/cloud mismatch, profile overrides, Windows/WSL and paths containing spaces. Reject project scope before writes; allow doctor/uninstall to use recorded profile paths with `version: null`.
- [ ] Add mutation-effect tests for an owned file, Markdown block, scalar JSON key, JSONC array entry and fake native package operation. Use jsonc-parser 3.3.1; exercise adjacent comments, deletion commas, sequential edit offsets and strict-JSON errors. Assert byte preservation outside owned regions.
- [ ] Add no-op rerun, stale-plan, concurrent-edit, malformed-marker/JSONC, duplicate-key, symlink-scope, read-only path and missing/corrupt state cases. Assert aliases of one canonical personal root share a record and mutations touching one physical settings file serialize.
- [ ] Implement command normalization and deterministic plan generation. Assert existing preferences survive omitted flags, explicit flags change only their intended values, unsupported schema/downgrade plans stop safely, and executable discovery is not active-host proof.
- [ ] Implement canonical-path locking, a small pending journal, scoped recovery copies, atomic file replacement and compare-before-compensation. Assert interrupted operations cannot silently resume; execution preserves the reviewed target, executing runtime version and normalized options.
- [ ] Inject failure after each planned mutation and verify only unchanged owned effects are reverted; preserve conflicting external edits and report residue.
- [ ] Verify `doctor` and dry-run by filesystem snapshots and process-call assertions. Neither may install, migrate, repair or make model calls.

**Acceptance:** BR-01, BR-02, BR-08, BR-10, BR-11 and BR-15 using fixtures. Native-host evidence is still pending.

## Task 3: Deliver the Pi native extension and package adapter

**Files:** create `src/pi.ts`, `src/hosts/pi.ts`, `test/pi.test.ts`, Pi fixtures and initial `compatibility.json`; add the Pi manifest entry and documented optional host peer to the package manifest.

**Consumes:** `transformMarkdown` from Task 1; owned state and plan/apply primitives from Task 2.

**Produces:** the `./pi` extension export, native exact-source installation plans, session `/bionic` controls and the first documented host capability record.

- [ ] Assert registration uses `messageTypes: ["assistant"]` and a defensive assistant check. Capture unchanged user/thinking/tool/custom input.
- [ ] Test live messages without IDs, restored sessions, width changes, multiple blocks and another transformer. Confirm repeat renders and options changes do not share stale content.
- [ ] Implement immutable options loading using `getAgentDir()` at use time, with `PI_CODING_AGENT_DIR` and `--agent-dir` fixtures. Do not load project option files. A missing options file uses defaults; a malformed file disables transformation with an actionable diagnostic.
- [x] Apply the reviewed 2 KiB UTF-8 Pi-only synchronous display cutoff established by the dated Node.js 24 Linux-native benchmark. Preserve the shared core and Reader 256 KiB contract; pass larger Pi messages through unchanged. Do not add a cache while repeated redraw remains within budget.
- [ ] Implement session `on`, `off`, `status`; assert session toggles do not persist and render callbacks perform no I/O.
- [ ] Implement exact personal package install/remove/update plans using the current Pi CLI. Assert neither `--local`, bare `pi update` nor all-extension update is emitted. Handle pinned-source replacement and report project shadowing without project edits.
- [ ] Test uninstall after Pi's executable is removed: safely clean owned files, retain state for any native-package residue, and return `partial` with the required native removal step when cleanup cannot finish.
- [ ] Load the packed release candidate in a disposable Pi v1.7.0 profile. Observe streaming, reload, resume and terminal resize; compare stored messages, model requests and machine outputs with originals.
- [ ] Record tested OS/profile/version and remaining native gaps in `skill-evals/bionic-reading/runs/`; mark only the observed matrix cells native-qualified.

**Acceptance:** BR-06, BR-07 and Pi portions of BR-08, BR-13 and BR-15.

## Task 4: Deliver Codex, Claude Code and OpenCode prompt integrations

**Files:** create `assets/fallback-prompt.md`, `src/prompt.ts`, `src/hosts/codex.ts`, `src/hosts/claude-code.ts`, `src/hosts/opencode.ts`, `test/prompt-hosts.test.ts` and host-specific synthetic fixtures; extend compatibility metadata.

**Consumes:** options and plan/apply/receipt contracts; spec section 9 and its primary upstream sources.

**Produces:** a single template generator and three targeted installation-plan adapters. Prompt routes remain best effort; they are not renderer implementations.

- [ ] Add fixtures for the complete template exclusion contract and the ratio/minimum-length substitutions without changing other behavioral instructions.
- [ ] For Codex, test nonempty override precedence, absent/empty files, `CODEX_HOME`, later shadowing, instruction-size limits, alternative instruction sources, malformed managed markers and exact-output tasks; edit one effective personal file.
- [ ] For Claude, test `keep-coding-instructions: true`, existing-style conflict, absent/prior `outputStyle`, user/project precedence, config-home override and user edits before uninstall.
- [ ] For OpenCode, test comments, multiple instruction entries, duplicates, `.json`/`.jsonc` precedence, supported config-root overrides and retention of global Claude fallback.
- [ ] Implement narrow edits through Task 2 primitives; preserve all unrelated data. Do not implement Cursor/ChatGPT account-settings automation; ChatGPT conversation behavior belongs to Task 5 and the Focus parent.
- [ ] Exercise each adapter in a disposable profile for a selected stable host version, then start a fresh session and observe prose, code, JSON, quoted content and generated-file tasks. Record observed model and failures without claiming universal prompt compliance.
- [ ] Keep CLI `configured` results separate from fresh-session observations in qualification evidence. Record shadowing, subagent limits, actual host/model versions and exact source revisions.

**Acceptance:** BR-09, BR-12 and prompt-host portions of BR-08, BR-11 and BR-15. Each host may be merged/reviewed independently without advertising unfinished adapters.

## Task 5: Deliver the CLI and portable skill workflow

**Files:** create `src/cli.ts`, `test/cli.test.ts`, package README, candidate `SKILL.md`, two references, the generated fallback template asset, `scripts/bionic-reading/sync-skill-assets.mjs`, activation cases and the repository `validate:bionic-reading` owning gate.

**Consumes:** Task 2 installation and receipt API; Tasks 3–4 host adapters; exact-version compatibility metadata.

**Produces:** the CLI commands/options/exit codes from the specification and one candidate skill with four finite workflows.

- [ ] Add argument/exit-code tests, one-JSON-document stdout assertions, invalid-input results, unresolved/manual receipts, `prompt --json`, reviewable dry-run plans with empty changed paths, and explicit unsupported strategy/scope results. Distinguish application read-only behavior from a package runner's earlier cache bootstrap.
- [ ] Implement CLI composition without exporting installer internals as public library APIs. Reject ignored or conflicting arguments. Keep the four local `AgentId` values; the ChatGPT conversation route is skill-level behavior, not a fictional local target.
- [ ] Write the skill's trigger/route logic and references: existing-authorization reuse, explicit target, cloud/local boundary, personal-profile announcement, exact-release invocation and stale-evidence reporting. Separate `runtimeVersion` from observed `installationVersion` in output.
- [ ] Exercise an update across two package fixtures with different template versions. Prove the selected release's executable applies its own template/migration and preserves stored options; do not pass a desired version into the old CLI.
- [ ] Test realistic agent invocations for setup/update/doctor/uninstall, bare options requests, ambiguous targets, remote execution and an existing conflicting Claude style. Use independent evaluators without leaking expected outcomes.
- [ ] Add the ChatGPT conversational setup/update/doctor/uninstall route using the packaged asset, with uninstall meaning conversation disable; distinguish it from plugin package management, the parent Reader tool route and persistent local setup. Assert it needs no executor, package bootstrap, MCP call or account-setting write. Explicit selected-text Reader requests follow the parent route without enabling either presentation skill or running installation workflows.
- [ ] Generate the skill's fallback template from the canonical package asset and assert byte identity. Install the candidate skill through clean-copy discovery; verify offline/manual output without registry access, then run its package bootstrap in a clean directory to prove no repository-relative runtime dependency.
- [ ] Run the owning package, skill, formatting and quality gates. Preserve the existing compiler lane and migration allowances.

**Acceptance:** BR-01, BR-02, BR-10, BR-13 and BR-15 across the advertised support set. Keep the candidate internal until admission is requested.

## Task 6: Qualify independent releases and public distribution

**Files:** create `scripts/bionic-reading/prepare-release.mjs`, `.github/workflows/release-bionic-reading.yml` and package release tests; update package-local version/changelog during authorized release preparation and the skill compatibility reference only after publication is verified. Preserve root Release Please configuration/version metadata. Update existing catalog/eval/manifests only at actual skill promotion.

**Consumes:** the packed candidate and compatibility evidence from Tasks 1–5, accepted ADR-0081 and existing protected catalog-release contracts.

**Produces:** independently prepared runtime releases and a documented skill-to-runtime compatibility relationship. Publishing and promotion remain separate authorized actions.

- [ ] Verify npm scope/name availability and maintainership; configure the dedicated protected workflow with an actually supported publication authentication method before making public install claims.
- [ ] Add release preparation tests proving package-only changes do not change the root catalog manifest, root tags, existing release-subject schema or profile assets.
- [ ] Implement explicit-version package preparation with a reviewable dry-run and `bionic-reading-vX.Y.Z` tags. Verify tag, package version, source commit, packed-artifact digest and qualification evidence before publication; leave the catalog publication state machine unchanged.
- [ ] Pack/install the candidate in clean environments; verify manifest exports, dependency closure, optional Pi peer behavior, license notices and absence of state/private evidence.
- [ ] Complete the native support matrix and document unqualified OS/host combinations. Re-run only gates required by changed contracts and publication intent.
- [ ] Prepare an exact version/digest handoff. Publish the runtime only when requested/authorized; update skill bootstrap to that actual qualified release.
- [ ] On explicit public admission, move the canonical candidate to `skills/productivity/bionic-reading/`, register the public productivity category as required, update metadata/catalog/manifests and regenerate the explicitly selected plugin projections. Include Focus only through its own descriptor and release contract. Verify standalone and selected bundle discovery/archives.

**Acceptance:** BR-13 and BR-14; release/admission records accurately separate implementation, observed behavior and publication.

## Completion and handoff

- [ ] Map BR-01 through BR-15 to actual results for the advertised support set, with package revision and host versions.
- [ ] Ensure native qualification, prompt limitations and pending manual steps remain visible in receipts and docs.
- [ ] Re-read the specification after implementation; resolve any changed interface or capability assumption through a reviewed spec update.
- [ ] Keep merge and publication separate from implementation verification.

This documentation PR does not check these implementation boxes. Its verification consists of source review, documentation/ADR consistency and the repository's applicable PR checks.
