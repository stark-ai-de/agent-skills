# stark AI Focus

Use the [public Focus page](https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-focus/) for product information. This document covers qualification and release operations.

Enable adaptive presentation for a conversation or select a profile yourself. By default, each eligible reply shows the active mode, for example **Focus · Auto → Caveman**. Human replies and subagent reports have independent defaults. Choose Bionic emphasis separately. Opening the Reader displays only the selected passage and lets you adjust emphasis or copy Markdown. Auto chooses a Ponytail strategy for authorized code changes. A scoped Ponytail selection or off setting takes precedence.

[Focus modes and profiles — German visual guide](https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-focus/modi/)

## Use Focus and Bionic Reading

Enable Focus and Bionic Reading independently in the current conversation. Installation alone does not enable either preference. Once the plugin is available in your host, select or mention stark AI Focus and try one of these prompts:

| Goal                                     | Example prompt                              |
| ---------------------------------------- | ------------------------------------------- |
| See the choices before enabling anything | “Show my Focus options.”                    |
| Enable adaptive presentation             | “Enable adaptive replies in this chat.”     |
| Select a profile manually                | “Use the I Have ADHD profile in this chat.” |
| Enable prefix emphasis independently     | “Enable Bionic Reading in this chat.”       |
| Inspect the current preferences          | “Show my Focus status.”                     |

Ask to turn Focus or Bionic Reading off to change only the named preference. Conversational Bionic formatting is best effort and is designed to preserve code, links and exact output. These prompts do not configure other chats.

### Personal defaults and the status line

To carry an explicit preference into new conversations, use a host that distinguishes your personal instructions from project instructions. For example, put this line in your personal Codex `AGENTS.md` when using the plugin.

```text
Use stark-ai-focus:focus-mode in Auto for replies to me. Set status display to on-change and Ponytail to off.
```

With the standalone skill, use `focus-mode` as the name. The host supplies the preference each time. Focus does not save it or treat a repository file as consent. If the source is unclear, enable Focus directly in the chat. A resumed chat that has lost its override state uses ordinary replies until you select a mode or reset Focus.

- “Show the Focus status line on every reply” selects `always`.
- “Show the status line only when it changes” selects `on-change`. A progress update can show the first label. The final reply then omits it if unchanged. Switching between manual Caveman and Auto → Caveman changes the label even though both use Caveman.
- “Turn the status display off” hides automatic labels while keeping the profile. “Show my Focus status” still works.

“Turn Focus off for this chat” suspends the personal default here. “Reset Focus” restores the inherited profile and display. Without an inherited profile, Focus stays off. Exact outputs, selected text, authored artifacts and standalone agent handoffs stay free of automatic labels.

### Read a passage

For a single passage, open the Reader:

```text
Open the stark AI Focus Reader for this text only: Grüße aus Köln – Äpfel & Öl.
```

Compare the original with formatted text, adjust emphasis, reset the Reader settings and copy Markdown. The interactive Reader requires host support for MCP Apps. If the view is unavailable, or you only want formatted text, use:

```text
Format this passage without opening Reader: Grüße aus Köln – Äpfel & Öl.
```

Reader controls affect only the supplied passage. Neither opening Reader nor formatting a passage enables Focus or Bionic Reading for the conversation.

## Privacy

servrox solutions UG operates stark AI Focus. The Reader and one-time formatter send the selected text and formatting options to the configured HTTPS service on Vercel. The rate-limit store receives operational counters and does not receive selected text. It requires no account. The application processes content in memory, does not fetch links embedded in the passage and does not store text or log payloads. The host can retain tool inputs, outputs and conversations under its own policy. Operating the service requires a deployment with request-body and upstream logging disabled. Conversational presentation alone makes no request to the formatting service.

## Support

Report reproducible issues through the [project issue tracker](https://github.com/stark-ai-de/agent-skills/issues). Include the plugin version, host and steps and use a synthetic passage when reporting text-related behavior. Use the [publisher’s private support contact](https://stark-ai-de.github.io/agent-skills/support/) for privacy or personal-data questions.

## Terms

Source and runtime components use the repository license and the third-party notices shipped with each artifact. Prefix emphasis is a presentation preference. The service provides no medical advice or guaranteed improvement in reading speed.

## Candidate packaging

Run `pnpm run package:focus-plugin --target openai` to build an upload candidate from the Focus sources. The OpenAI ZIP contains `.codex-plugin/plugin.json` and an anonymous HTTPS connection in `.mcp.json`. The portable target declares the same connection in its root `mcp.json`. The packager uses the registered Focus endpoint by default.

Use a packaged candidate to verify the listing and Reader behavior in supported hosts. The [Focus specification](../../specs/focus-plugin-spec.md) describes the product acceptance cases.

## Catalog release and Git hosting

The shared catalog release takes Focus only when its admitted package changes. Verify the archive name, plugin version and SHA-256 from the GitHub release subject before handing off the ZIP. Keep the existing anonymous MCP URL and submitted video URL until their replacements have been verified through the portal.

The repository-root Vercel configuration builds separate Focus and Developer Tools functions. In a staged Git build, set the Focus rate-limit variables and allow the shared and legacy hosts. Use separate Focus and Developer Tools challenge variables. Configure the production project to stage deployments without automatically assigning production domains.

For the Git pilot, run `packages/focus-mcp/scripts/qualify-endpoint.mjs --git-observation` with the deployment URL, deployment ID and Git revision. Use `--protected` on the staged production deployment if it requires Vercel authentication. Before activation and again on the public alias after promotion, the command calls both Focus tools, compares every retained Reader resource digest and confirms readiness remains unchanged. It accepts both `/focus/mcp` and the retained `/mcp` route. Record both `git-deployment-observation` results with the ZIP SHA-256 and the Reader observation when applicable.

A Git observation records endpoint behavior without attesting a prebuilt service archive. The protected service rollback uses the default qualification mode with the attested `--serviceDigest`, which performs the same endpoint checks and emits `kind: "deployment"`.

Retain the protected service workflow until the Git deployment has passed its hosted checks. Keep submitted video URLs and the existing per-host endpoints reachable during the migration.

## First public release

Use the `focus-plugin.zip` linked in the catalog release issue. The issue records the plugin version and SHA-256. Its single connection must be `https://focus-mcp.stark-ai.de/mcp` with no authentication.

1. Qualify the exact candidate privately in Chat and Work. Record the version, archive digest and service and Reader identities. Verify the mode indicator, appearance during progress, exact output, independent Bionic Reading and Reader controls.
2. Record the walkthrough using the exact candidate in ChatGPT, with synthetic text. Show Auto and manual selection, simple formatting, opening the Reader, adjusting emphasis, resetting and copying, and a request without a selected passage. Host the MP4, English captions and transcript at a versioned Focus path on the existing review site. Check playback anonymously before setting `review.demo_recording_url` in the Focus source.
3. Build the public ZIP after skill admission and validate the metadata it imports. Select the verified **servrox solutions UG** identity and an eligible OpenAI project. Create or resume the **With MCP** draft and upload the exact ZIP.
4. Use the exact portal challenge for `focus-mcp.stark-ai.de`. Configure `OPENAI_APPS_CHALLENGE` in Vercel Production and deploy through the protected service workflow. Check direct HTTPS, HTTP 200 and exact plain-text bytes at `/.well-known/openai-apps-challenge` without printing the challenge. Confirm **Verified** in the OpenAI portal. Rescan and verify `format_text`, `open_reader`, their read-only annotations and the Reader UI resource.
5. Check the imported five positive and three negative review cases, hosted demo, release notes, available countries and German translation. Record upload, domain verification, scan, review and publication separately. Verify a fresh installation from the directory after publication.
