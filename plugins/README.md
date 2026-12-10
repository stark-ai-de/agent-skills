# Plugins

## Ads API by stark AI

[`stark-ai-ads.source.json`](stark-ai-ads.source.json) defines the independent Ads product. It packages the canonical `openai-advertiser-api` skill with a configured remote OAuth MCP connection. The runtime is maintained under [`packages/openai-ads-mcp`](../packages/openai-ads-mcp/README.md); the [Ads listing guide](../docs/listing/openai/stark-ai-ads.md) describes deployment, reproducible packaging and public qualification.

See the [service map](../docs/services.md) for the single-repository structure and separate deployments. Run `pnpm run validate:ads-mcp` with a disposable `ADS_TEST_DATABASE_URL` and `pnpm run validate:ads-plugin` for qualification with synthetic Ads data. `pnpm run package:ads-plugin -- --server-url "$ADS_PLUGIN_MCP_URL"` requires the actual selected HTTPS endpoint. The Ads package has its own identity and source manifest; the existing Developer release profiles continue to use their current membership and release artifacts.

## stark AI Developer

### Where to install Developer

| Host        | Installation                                                                                                                                                                                                              |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex CLI   | Follow the [repository marketplace commands](../README.md#install-the-portable-codex-plugin) for the portable plugin.                                                                                                     |
| ChatGPT     | Open the [Developer skills listing](https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e) or the [Developer Tools listing](https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8). |
| Claude Code | Choose [standalone skills](../skills/README.md#install-a-skill) or [build and validate the native package](#build-and-validate-the-claude-code-package) from source.                                                      |
| Cursor      | Choose [individual skills](../skills/README.md#install-a-skill) for Cursor.                                                                                                                                               |

Choose **stark AI Developer** for the skills-only ChatGPT bundle. **stark AI Developer Tools** adds remote skill and plugin metadata checks to the same skills; explicitly supplied metadata is processed by the publisher-operated service. The [metadata service guide](../packages/skill-metadata-mcp/README.md) explains its inputs and boundaries. The local SSH runtime described below belongs to the portable and Claude packages.

`plugins/stark-ai-developer/` is the generated Agent Plugins package that Codex
loads through `.agents/plugins/marketplace.json`. Do not hand-edit it, including
copies under `plugins/stark-ai-developer/skills/`.

[`stark-ai-developer.source.json`](stark-ai-developer.source.json) is a sibling
homemade source file, never inside the generated package. It keeps two jobs as
fields, not folders:

- membership: `id` (`codex`), `displayName`, `description`, `skills[]`, `mcp[]`, and
  `distributions`
- plugin identity: `pluginId`, `version`, `listingId`, `submissionType`,
  `publicListingStrategy`, `outputs`, `contractSnapshots`, and `build`

`$schema` points at the colocated
[`stark-ai-developer.source.schema.json`](stark-ai-developer.source.schema.json).
Generated `plugin.json` files use the official
[Agent Plugins 1.0.0 schema](https://agent-plugins.org/schemas/1.0.0/plugin.schema.json);
the offline pin lives under `scripts/vendor/agent-plugins/1.0.0/`.

Membership is an explicit, version-controlled allowlist of canonical public
skills. Category membership and directory discovery do not add skills.
Canonical skills remain under `skills/<category>/<skill>/`. The `id` and
`skillsCliAgent` remain `codex` because they identify the existing Codex
install target; `displayName` identifies the public distribution.

Portable Agent Plugins packages and client-native adapters follow
[ADR-0070](../docs/adrs/0070-consume-pinned-ssh-runtime-artifacts-from-an-independent-repository.short.md) ([Long, canonical](../docs/adrs/0070-consume-pinned-ssh-runtime-artifacts-from-an-independent-repository.long.md) · [Guide](../docs/adrs/0070-consume-pinned-ssh-runtime-artifacts-from-an-independent-repository.guide.md)).
Canonical SSH sources belong to
[`stark-ai-de/ssh-manager`](https://github.com/stark-ai-de/ssh-manager).
The SSH runtime is imported from this independently maintained producer as a pinned
artifact under `vendor/ssh-manager/runtime/`. Its manifest digest, complete file
inventory, producer commit and dependency notices are verified before use.

To update the runtime, review the producer revision and artifact manifest digest,
then run `node scripts/ssh/import-artifact.mjs <runtime-directory> <reviewed-pin.json>`.
The pin JSON contains `version`, `sourceRepository`, `sourceCommit` and
`manifestSha256`; import verifies the complete payload before replacing it.
Generation is offline and installs no dependencies at MCP startup.

`mcp[].targets` selects `portable`, `claude`, or both; omitting `mcp` or using an
empty array produces skills-only packages. Each target is generated directly
from canonical skill files and, when selected, the verified artifact.

Outputs are the portable projection under `plugins/stark-ai-developer/`, the
OpenAI-native archive under `dist/openai/`, the Claude-native archive under
`dist/claude/`, and optional standalone skill archives under `dist/skills/`.
The existing OpenAI skills-only profile contains no MCP connection; its independently identified remote profile uses the metadata service configured in the source manifest. [ADR-0076](../docs/adrs/0076-publish-selected-openai-profiles-in-parallel.short.md) ([Long, canonical](../docs/adrs/0076-publish-selected-openai-profiles-in-parallel.long.md) · [Guide](../docs/adrs/0076-publish-selected-openai-profiles-in-parallel.guide.md)) governs those profiles. `pnpm run build:ssh` verifies
and materializes the imported runtime under `dist/ssh-runtime/`; it does not
compile producer sources. `pnpm run sync:agent-plugin` regenerates the portable
projection. `pnpm run package:claude-plugin` uses disposable native staging and
works without a portable projection. Its root `.mcp.json` is automatically
loaded by Claude and is not also referenced in the native manifest.

### Build and validate the Claude Code package

From a repository checkout with the [pinned toolchain](../package.json) and [dependencies installed](../CONTRIBUTING.md#validation), run these commands at the repository root:

```bash
pnpm run package:claude-plugin
pnpm run validate:claude-plugin
```

The validator selects the default generated archive. For a custom output path, use `pnpm run validate:claude-plugin -- --archive /path/to/plugin.zip`. This checks the Claude ZIP offline against canonical files, provenance, Git modes and the pinned runtime.

Extract that ZIP into its own empty directory, preserving `.claude-plugin/` and `.mcp.json`. Replace the path below with the directory containing `.claude-plugin/plugin.json` and validate it with your installed Claude CLI:

```bash
claude plugin validate "/absolute/path/to/extracted-plugin"
```

This native validation is a separate manual merge gate; record CLI version, OS, PR commit, ZIP SHA-256, exit code and warnings. Offline validation does not establish this native result.

After native validation succeeds, open a terminal in your project directory and load the extracted plugin for one session:

```bash
claude --plugin-dir "/absolute/path/to/extracted-plugin"
```

This [session-only loading route](https://code.claude.com/docs/en/plugins/create#load-a-plugin-for-one-session) makes the bundled skills and local SSH MCP connection available for that session. See [local SSH setup](../README.md#local-ssh-management) for trust, capabilities and lifecycle. Listing copy lives in
`docs/listing/openai/`. First-publication portal observations live in
`docs/listing/openai/stark-ai-developer-first-publication.md`. Catalog version
stays in `package.json`; plugin version stays in this sibling source file.

## Update membership or identity

1. Edit [`stark-ai-developer.source.json`](stark-ai-developer.source.json).
2. Keep `name` equal to the canonical `SKILL.md` frontmatter name.
3. Keep `source` under the public root `skills/`; never select incubator,
   Cursor operations, or Claude operations content for a Codex distribution.
4. Keep entries in the documented install order.
5. Update product routing, plugin evaluation cases, plugin version, release
   notes, and listing capabilities when public behavior changes.
6. After a bundled-skill or membership change, run `npm run sync:agent-plugin`.
7. Run:

```bash
npm run validate:bundles
```

The validator checks the source schema, canonical source boundaries, skill
names, filesystem safety, and the README Codex install command.
