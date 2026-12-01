# Focus plugin specification

Status: Implementation specification for PR review; documentation only.
Owner: stark-ai-de.
Source review date: 2026-12-01.
Repository baseline: `09a8b5f47780d77aadd3d57c3665910765b47e32`.
Working display name: `stark AI Focus`.
Proposed product slug: `stark-ai-focus`.

## 1. Outcome and ownership

Deliver an independently installable plugin for reading and attention-friendly interaction, starting with Bionic Reading and an original focus-mode skill. The broader name accommodates future presentation and task-support workflows without renaming the formatter runtime. The maintainer requested this product boundary and its evaluation for ChatGPT Web; this PR specifies it without creating, installing or publishing a plugin.

This document owns plugin composition, conversational behavior, packaging, ChatGPT qualification and the MCP expansion decision. The [Bionic Reading specification](bionic-reading-spec.md) and [implementation plan](bionic-reading-implementation-plan.md) own the formatter, local-agent installer and their acceptance criteria. The runtime remains `@stark-ai/bionic-reading`; plugin and runtime versions are independent.

The product boundary is [ADR-0082](../adrs/0082-distribute-focus-as-an-independent-skills-first-plugin.short.md) ([Long, canonical](../adrs/0082-distribute-focus-as-an-independent-skills-first-plugin.long.md) · [Guide](../adrs/0082-distribute-focus-as-an-independent-skills-first-plugin.guide.md)). Bionic ownership remains [ADR-0081](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.short.md) ([Long, canonical](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.long.md) · [Guide](../adrs/0081-own-bionic-reading-as-a-skill-and-versioned-package.guide.md)). Both are Proposed; acceptance follows normal review. If the competing next-ID decision in PR #212 merges first, renumber both still-proposed records and references before merge.

## 2. MVP and composition

The first plugin contains exactly two original canonical skills:

| Skill            | Responsibility                                              | Initial behavior                                                                                                         |
| ---------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `bionic-reading` | Prefix emphasis and supported local installation workflows. | In ChatGPT, activate the prompt preference in the current conversation; local-agent installation follows the child spec. |
| `focus-mode`     | Response density and presentation of the next action.       | Apply explicitly selected conversational preferences without changing the requested task or its completion standard.     |

Create candidates under `incubator/skills/productivity/<skill>/` with the internal marker. Explicit public admission moves them to `skills/productivity/<skill>/` and adds the public category/index entries. One source serves standalone installation and plugin packaging. References, examples and skill-local OpenAI metadata remain beside that source; generated archives contain byte-identical copies.

Future task decomposition, reading assistance or coaching skills require their own useful scope, original instructions, evaluation and explicit membership update. An idea is not a placeholder catalog entry. The mentioned “I have ADHD” skill is inspiration for the class of workflow, not authorization to copy its instructions or infer a diagnosis. This product makes no clinical, treatment or reading-speed claim and does not request health information to select a presentation preference.

The MVP has no publisher-operated server, user database, synchronization, background timer, automatic reminders, widget, browser extension or transcript renderer. Its conversational path needs no shell, local executor, npm package or account connection. The number of skills is not a reason to add an MCP server.

## 3. Focus-mode behavior

The finite workflow inventory is `enable`, `adjust`, `status`, `disable`. For a clear request, state the selected current-conversation preference and proceed. A bare onboarding/options invocation presents the inventory and available preferences without treating installation as consent to enable every mode.

| Preference               | Values                            | Default on explicit enable                                                      |
| ------------------------ | --------------------------------- | ------------------------------------------------------------------------------- |
| Response density         | `compact`, `balanced`, `detailed` | `compact`: lead with the result, use short sections, retain necessary evidence. |
| Next-action presentation | `single`, `overview`              | `single`: highlight the immediate next action where one is useful.              |

`adjust` changes only named preferences; `status` reports the conversation's selected values and their scope, not an account setting or server readback. `disable` stops these additions while preserving other user instructions. Missing conversation history means the skill asks for or offers the desired settings; it must not claim to remember a durable profile. No state file is necessary.

Single-action presentation must not become one-step-at-a-time execution: finish the authorized task, do not stop after the first implementation step, and do not create approval questions merely to pace the answer. Preserve requested detail, factual qualifications, citations and important alternatives. Explicit output formats, exact quotations, code, JSON and file contents take precedence over presentation preferences. A user asking for a full plan receives the full plan even when one immediate action is highlighted.

Focus-mode controls structure and density; Bionic Reading controls prefix emphasis. Enabling one does not enable the other. Onboarding offers them independently and retains any explicit existing choice. Compose structure first and apply emphasis once to eligible prose; preserve the child spec's exclusions. Disabling focus-mode does not remove a Bionic installation, and disabling Bionic does not reset density. Conflicting instructions are explained narrowly rather than silently overwritten.

## 4. ChatGPT Web contract

Target both Chat and Work where plugins/skills are available to the user's account or workspace. The [skills documentation](https://learn.chatgpt.com/docs/build-skills) supplies the instruction mechanism; account availability and actual behavior still require observation. An installed plugin makes the skills available for selection and relevant invocation. It does not establish an always-on global response filter or change every future conversation.

Set onboarding to `./skills/focus-mode/SKILL.md`. When onboarding runs, offer density, next-action and optional Bionic choices in ordinary language. Honor an already clear request instead of restarting an interview. State “enabled for this conversation” only after applying that instruction; distinguish it from plugin installation and a local-agent configuration write. Provide a copyable preference prompt if the user requests reuse elsewhere, without claiming to have changed ChatGPT account settings.

In both Chat and Work, a request to change the current conversation takes the instruction route even if a shell happens to exist. An explicit request to configure a different local agent uses the Bionic target/authority rules; a cloud shell is not evidence of access to the user's desktop. ChatGPT is a skill-level route, not a new local-installer `AgentId`.

Package update and host plugin uninstall are separate from either skill's disable workflow. Update the installed package through the host's supported lifecycle and observe its new version; do not claim that existing conversation instructions were replaced. Uninstall removes future skill availability, but does not erase instructions already supplied in the current conversation. Verify host availability in a fresh conversation separately from disabling a current-chat preference.

Normal assistant prose remains model-generated. Neither the plugin nor a future tool result has a documented general-purpose hook to rewrite all existing/future ChatGPT transcript messages. Prompt emphasis can affect generated tokens and stored conversation text; the Pi display-only guarantee must not be applied to this route.

## 5. Packaging and source contracts

Use the current root-manifest format from the [OpenAI package guide](https://developers.openai.com/plugins/build/plugins): root `plugin.json`, root `skills/`, and OpenAI settings under `extensions.com.openai`. The portable schema remains `https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`; do not invent a `schemaVersion: 2` field. Omit the optional `.codex-plugin` fallback for this new product.

| Proposed source or output                                                                 | Owner                                                                                                       |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `plugins/stark-ai-focus.source.json` and `plugins/stark-ai-focus.source.schema.json`      | Product identity/version, exact two-skill allowlist, source paths, metadata, assets and contract snapshot.  |
| `plugins/assets/stark-ai-focus/`                                                          | Original light/dark listing logos and Composer icons.                                                       |
| `scripts/plugin/package-focus-plugin.mjs`                                                 | Small product-specific entry point using generic safe-copy, provenance and reproducible-archive primitives. |
| `scripts/plugin/validate-focus-plugin.mjs` and `scripts/validation/test-focus-plugin.mjs` | Descriptor, manifest, membership, archive and existing-product regression checks.                           |
| `docs/listing/openai/stark-ai-focus.md`                                                   | Publication, support, privacy and exact-artifact handoff guide.                                             |
| `skill-evals/stark-ai-focus/`                                                             | Routing/composition cases and dated ChatGPT observations.                                                   |
| `dist/openai/stark-ai-focus-<version>.zip`                                                | Generated distribution from tracked canonical inputs; no committed adapter tree.                            |

The descriptor validates unique skill names and safe repository-relative source paths, explicit assets, product version and accessible publisher URLs. Development qualification may explicitly select internal candidates; a public package requires admitted sources. Record the selected channel in provenance. Fail on missing/unimplemented members, symlinks, untracked release inputs, path traversal, duplicate archive entries or unexpected payloads.

The generated manifest keeps name, version and portable identity at root. Its `extensions.com.openai` contains the onboarding path and interface metadata, including real publisher/support/policy URLs and packaged image paths. Describe the two workflows accurately in the descriptor and starter prompts. Use only capability fields accepted by the current schema; do not invent read/write tool capabilities for this skills-only product. For a skills-only package, omit MCP configuration and MCP review material, as directed by the [submission guide](https://developers.openai.com/plugins/deploy/submission). Do not fabricate tool calls, credentials, demo evidence or public listing IDs.

The allowlist contains root manifest, selected canonical skill trees, assets, license, generated README and source manifest. Exclude runtime bundles, `node_modules`, credentials, local state, hooks, MCP configuration and any requirement for local execution. Skill metadata is copied unchanged; add missing metadata at the canonical source rather than overlaying it during packaging. A shared formatter source does not mean embedding its npm runtime in the Web plugin.

Existing Developer V1 generators and profile membership remain unchanged. `scripts/lib/release-descriptor.mjs` and `scripts/lib/openai-projection.mjs` currently select Developer-specific sources/semantics; do not pretend they accept a new arbitrary product. Reuse generic file/archive helpers, adding a narrow Focus builder instead of rewriting all product pipelines. Existing catalog subjects and accepted [ADR-0076](../adrs/0076-publish-selected-openai-profiles-in-parallel.short.md) ([Long, canonical](../adrs/0076-publish-selected-openai-profiles-in-parallel.long.md) · [Guide](../adrs/0076-publish-selected-openai-profiles-in-parallel.guide.md)) and [ADR-0077](../adrs/0077-protect-multi-profile-release-subjects-and-publication.short.md) ([Long, canonical](../adrs/0077-protect-multi-profile-release-subjects-and-publication.long.md) · [Guide](../adrs/0077-protect-multi-profile-release-subjects-and-publication.guide.md)) retain their boundaries.

## 6. MCP evaluation and future boundary

| Candidate capability                       | Incremental value of MCP                                                               | Decision                                                                                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| More instruction-only skills               | Packaging already distributes instructions.                                            | No server required.                                                                                                                                               |
| Deterministic formatting of selected text  | Reuse the pure formatter with explicit input, stable output and limits across clients. | Credible future tool; does not transform all chat responses automatically.                                                                                        |
| Dedicated reader with a toggle/slider      | A tool-backed UI could compare original/formatted text in its own view.                | Evaluate through the [MCP UI guide](https://developers.openai.com/plugins/build/chatgpt-ui); neither a transcript-wide renderer nor durable cross-client storage. |
| Opt-in preference synchronization          | Authenticated durable preferences shared across supported clients.                     | Add only for an expressed cross-session/device need; requires storage and lifecycle operations.                                                                   |
| Persistent focus sessions or task progress | A service can retain user-selected state and integrate real external systems.          | Separate feature contract; timers/reminders require an actual supported scheduler and notification route.                                                         |

The current [submission flow](https://developers.openai.com/plugins/deploy/submission) does not support adding MCP to an already published skills-only plugin. Choose skills-only `stark-ai-focus` for the MVP and document a future separately identified `stark-ai-focus-tools` companion if useful server functionality is approved. That companion contains service-orchestration instructions only; it does not duplicate the base Bionic/focus-mode skills or compete for their activation. If one combined identity becomes a firm requirement before initial public submission, revise this decision and include a genuinely useful, qualified MCP capability in the initial ZIP. Create the correctly typed candidate/draft as required; do not assume an existing skills-only draft can convert in place. Do not deploy a dummy server to reserve that possibility.

Bounded future tool concepts are `format_text`, `get_preferences`, `update_preferences`, and `delete_preferences`. `format_text` accepts only explicitly selected Markdown/options, uses the Bionic core's preservation and size limits, returns transformed text plus outcome metadata, and does not persist content by default. Preference tools derive identity from the authenticated principal in verified request credentials and authorize every read/write against that principal, not a model-supplied arbitrary account ID. They accept a small allowlisted preference schema; writes require user intent, concurrency/version checks, and deletion/readback tests. Do not store diagnoses or infer sensitive attributes from preference choices.

A future `packages/focus-mcp/` would own server code, deployment and operational evidence independently of the plugin archive and Bionic core. Before approval, specify transport, authentication, account isolation, retention/deletion, rate/input limits, observability and UI needs against the selected capabilities. A stateless formatter does not justify a preference database; durable synchronization does. No server, schema, endpoint or service account is implemented by this MVP.

## 7. Implementation sequence

1. **Canonical workflows:** create `focus-mode/SKILL.md`, concise preferences/composition references and `agents/openai.yaml`; complete the Bionic child plan for each advertised route. Add independent activation/evaluation cases for enable, adjustment, status, disabling, exact output, detailed tasks and combined modes. Gate: no medical inference, artificial task stopping, duplicate formatting or undeclared persistence.
2. **Product descriptor and assets:** add the Focus descriptor/schema, original images and listing guide. Select only implemented canonical members. Gate: validate metadata, source paths, onboarding target, license and independent version ownership.
3. **Package and validator:** implement the narrow builder/validator and `validate:focus-plugin` owning command. Reuse current archive primitives and test a clean packed artifact, byte-identical skills, reproducibility, rejected extra payloads and unchanged Developer release outputs. Gate: no local execution/MCP dependency in the conversational package.
4. **ChatGPT qualification:** install an authorized private candidate and exercise both Chat and Work without shell/npm. Run the acceptance cases below, record surface/model/date/source revision/archive digest and limitations, then verify disable/remove behavior. Gate: actual activation evidence; archive checks alone are insufficient.
5. **Release handoff:** after explicit admission, prepare an independently versioned Focus ZIP and `stark-ai-focus-vX.Y.Z` component tag using proposed `scripts/plugin/prepare-focus-release.mjs` and `.github/workflows/release-focus-plugin.yml` with a protected publication step. Bind the exact archive digest to source/qualification evidence. Update skills or metadata only with a new product package version. Gate: separately authorized upload/review/publication and observed installation; preserve catalog/root release identity.

Proposed implementation commands are `pnpm run validate:focus-plugin`, `node --test scripts/validation/test-focus-plugin.mjs`, and `node scripts/plugin/package-focus-plugin.mjs --channel candidate --output <path>`. Public packaging uses `--channel public` and admitted sources. These commands do not exist merely because this specification names them. Use the existing formatter/quality gates for changed boundaries and the Bionic owning checks only when that contract changes.

## 8. Acceptance and user verification

| ID    | Required evidence                                                                                                                                         |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FP-01 | Exactly two implemented original skills, one canonical source each, byte-identical packaged metadata/assets and no planned-skill placeholders.            |
| FP-02 | Root-manifest/schema and onboarding validation; no compatibility overlay, MCP, hook, executable runtime or local-executor requirement.                    |
| FP-03 | Current-conversation enable/adjust/status/disable works in observed Chat and Work without shell access or account-setting claims.                         |
| FP-04 | Density, detailed requests and next-action presentation preserve task completion, citations, code, JSON and artifact content.                             |
| FP-05 | Focus and Bionic activate independently, compose once and disable independently; existing user choices survive onboarding.                                |
| FP-06 | Clear cloud/local routing; a desktop configuration request cannot succeed by editing an unrelated cloud home.                                             |
| FP-07 | Exact package membership/provenance, reproducible ZIP and independent version/tag; existing Developer artifacts and release-subject membership unchanged. |
| FP-08 | Candidate admission, artifact validation, native observation, portal scan/review and publication have separate dated evidence.                            |

User verification starts with a new Chat conversation: invoke setup, choose compact responses without Bionic, ask for a detailed explanation, then enable Bionic and request prose plus exact code/JSON. Confirm that the detailed request is respected, formatting exclusions survive and status reports conversation scope. Disable each preference separately. Repeat in Work with no shell calls; begin another new conversation and confirm no automatic cross-chat persistence is claimed. Record actual behavior and failures rather than marking every available surface qualified from one successful run.

## 9. Source challenge, risks and completion

The review replaces three assumptions: a plugin needs a server to work in ChatGPT Web; every product must copy Developer's two listings; installing a presentation skill changes all future responses globally. The cited primary package/skills/submission contracts support a skills-first product, while native observations establish the actual surface behavior. They do not prove universal prompt compliance or account eligibility.

Main risks are prompt inconsistency, two skills competing for output style, packaging drift and future MCP migration constraints. The acceptance cases, single canonical sources, dedicated product descriptor and explicit companion boundary address those risks. Third-party inspiration is evaluated for ideas; repository instructions remain original. Review mutable upstream packaging rules again before implementation and publication, without rewriting accepted existing-product contracts speculatively.

The private MVP is done when FP-01 through FP-07 pass for the advertised surfaces and FP-08 records the exact achieved stage; unrequested public submission/publication remain explicitly pending. The two skills and installable package must be usable, and the handoff must distinguish built, installed, observed and published outcomes. Public release adds the separately authorized admission and publication gates from step 5. This documentation change is done when the parent/child contracts and proposed ADRs are coherent and relevant formatting, link, ADR and hosted checks pass. No architecture discovery phase or MCP deployment is required to begin the chosen MVP after maintainer review.
