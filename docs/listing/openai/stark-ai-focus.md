# stark AI Focus

Use the [public Focus page](https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-focus/) for product information. This document covers qualification and release operations.

Enable adaptive presentation for a conversation or select a profile yourself. Each eligible reply shows the active mode, for example **Focus · Auto → Caveman**. Human replies and subagent reports have independent defaults. Choose Bionic emphasis separately. Opening the Reader displays only the selected passage and lets you adjust emphasis or copy Markdown. The coding strategy Ponytail requires its own opt-in.

## Privacy

servrox solutions UG operates stark AI Focus. The Reader sends the selected text and formatting options to the configured HTTPS service on Vercel. The rate-limit store receives operational counters and does not receive selected text. It requires no account. The application processes content in memory, does not fetch links embedded in the passage and does not store text or log payloads. The host can retain tool inputs, outputs and conversations under its own policy. Operating the service requires a deployment with request-body and upstream logging disabled. Conversational presentation alone makes no Reader request.

## Support

Report reproducible issues through the [project issue tracker](https://github.com/stark-ai-de/agent-skills/issues). Include the plugin version, host and steps and use a synthetic passage when reporting text-related behavior. Use the [publisher’s private support contact](https://stark-ai-de.github.io/agent-skills/support/) for privacy or personal-data questions.

## Terms

Source and runtime components use the repository license and the third-party notices shipped with each artifact. Prefix emphasis is a presentation preference. The service provides no medical advice or guaranteed improvement in reading speed.

## Candidate qualification

Build the service, qualify its HTTPS endpoint and collect compatibility evidence before packaging. Use the With MCP submission path. Record the archive SHA-256, immutable service and formatter builds, versioned Reader resource, host/protocol versions and observations on Chat and Work. Verify off/reset, headless fallback, outage handling and rollback against the previous UI resource.

Focus uses one anonymous HTTPS endpoint. The portable ZIP declares its transport and URL in root `mcp.json`. To build the OpenAI upload, pass `--target openai` to `pnpm run package:focus-plugin` with the signed deployment evidence. The OpenAI ZIP uses `.codex-plugin/plugin.json` and one `.mcp.json` with `extensions.com.openai.auth.type` set to `none`. The component release uses this target. Verify the uploaded archive and both Reader tools in each supported host.

See the [Focus specification](../../specs/focus-plugin-spec.md) for all acceptance fixtures. Candidate creation, domain verification, portal review and publication have distinct evidence requirements.

## Catalog release and Git hosting

The shared catalog release takes Focus only when its admitted package changes. Verify the archive name, plugin version and SHA-256 from the GitHub release subject before handing off the ZIP. Keep the existing anonymous MCP URL and submitted video URL until their replacements have been verified through the portal.

The repository-root Vercel configuration builds separate Focus and Developer Tools functions. In a staged Git build, set the Focus rate-limit variables and allow the shared and legacy hosts. Use separate Focus and Developer Tools challenge variables. Configure the production project to stage deployments without automatically assigning production domains.

For the Git pilot, run `packages/focus-mcp/scripts/qualify-endpoint.mjs --git-observation` with the deployment URL, deployment ID and Git revision. Use `--protected` on the protected preview. Before activation and again on the public alias after promotion, the command calls both Focus tools, compares every retained Reader resource digest and confirms readiness remains unchanged. It accepts both `/focus/mcp` and the retained `/mcp` route. Record both `git-deployment-observation` results with the ZIP SHA-256 and the Reader observation when applicable.

A Git observation records endpoint behavior without attesting a prebuilt service archive. It cannot satisfy the deployment-qualification schema, plugin packaging or signed rollback. Those existing release operations continue to use the default qualification mode with the required attested `--serviceDigest`, which performs the same full endpoint checks and emits `kind: "deployment"`.

Retain the protected service workflow and component publication path until the Git deployment and common release path have passed their hosted checks. Keep submitted video URLs and the existing per-host endpoints reachable during the migration.

## First public release

Use the GitHub component release and its verified `focus-plugin.zip`. Its single connection must be `https://focus-mcp.stark-ai.de/mcp` with no authentication. Record the Git tag, SHA-256, deployment qualification and signed rollback beside the verified archive. The GitHub workflow prepares a draft release. After the maintainer publishes it, download the public asset and confirm its SHA-256 again.

1. Qualify the exact candidate privately in Chat and Work. Record the version, archive digest and service and Reader identities. Verify the mode indicator, appearance during progress, exact output, independent Bionic Reading and Reader controls.
2. Record the walkthrough using the exact candidate in ChatGPT, with synthetic text. Show Auto and manual selection, simple formatting, opening the Reader, adjusting emphasis, resetting and copying, and a request without a selected passage. Host the MP4, English captions and transcript at a versioned Focus path on the existing review site. Check playback anonymously before setting `review.demo_recording_url` in the Focus source.
3. Build the public ZIP after skill admission and validate the metadata it imports. Select the verified **servrox solutions UG** identity and an eligible OpenAI project. Create or resume the **With MCP** draft and upload the exact ZIP.
4. Use the exact portal challenge for `focus-mcp.stark-ai.de`. Configure `OPENAI_APPS_CHALLENGE` in Vercel Production and deploy through the protected service workflow. Check direct HTTPS, HTTP 200 and exact plain-text bytes at `/.well-known/openai-apps-challenge` without printing the challenge. Confirm **Verified** in the OpenAI portal. Rescan and verify `format_text`, `open_reader`, their read-only annotations and the Reader UI resource.
5. Check the imported five positive and three negative review cases, hosted demo, release notes, available countries and German translation. Record upload, domain verification, scan, review and publication separately. Verify a fresh installation from the directory after publication.
