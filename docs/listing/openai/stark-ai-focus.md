# stark AI Focus

Enable adaptive presentation for a conversation or select a profile yourself. Human replies and subagent reports have independent defaults. Choose Bionic emphasis separately. Opening the Reader displays only the selected passage and lets you adjust emphasis or copy Markdown. The coding strategy Ponytail requires its own opt-in.

## Privacy

The Reader sends the selected text and formatting options to the configured HTTPS service. It requires no account. The application processes content in memory, does not fetch links embedded in the passage and does not store text or log payloads. The host can retain tool inputs, outputs and conversations under its own policy. Operating the service requires a deployment with request-body and upstream logging disabled. Conversational presentation alone makes no Reader request.

## Support

Report reproducible issues through the [project issue tracker](https://github.com/stark-ai-de/agent-skills/issues). Include the plugin version, host and steps and use a synthetic passage when reporting text-related behavior.

## Terms

Source and runtime components use the repository license and the third-party notices shipped with each artifact. Prefix emphasis is a presentation preference. The service provides no medical advice or guaranteed improvement in reading speed.

## Candidate qualification

Build the service, qualify its HTTPS endpoint and collect compatibility evidence before packaging. Use the With MCP submission path. Record the archive SHA-256, immutable service and formatter builds, versioned Reader resource, host/protocol versions and observations on Chat and Work. Verify off/reset, headless fallback, outage handling and rollback against the previous UI resource.

The Agent Plugins 1.0.0 MCP JSON Schema omits per-server extensions and rejects them as additional properties. OpenAI specifies per-server authentication under that extension. Focus emits the documented anonymous OpenAI declaration. Record portal validation and host negotiation on the exact artifact before any public submission. A portable validation performed after stripping the extension qualifies the portable fields only.

See the [Focus specification](../../specs/focus-plugin-spec.md) for all acceptance fixtures. Candidate creation, domain verification, portal review and publication have distinct evidence requirements.
