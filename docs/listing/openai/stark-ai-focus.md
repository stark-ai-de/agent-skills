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

Focus uses an anonymous HTTPS endpoint. Its server entry contains only the transport type and URL. The Windows client rejected a per-server authentication extension while building the server list. Validate the shipped descriptor directly and record portal import and tool discovery on the exact artifact before public submission.

See the [Focus specification](../../specs/focus-plugin-spec.md) for all acceptance fixtures. Candidate creation, domain verification, portal review and publication have distinct evidence requirements.

## First public release

Use the GitHub component release and its verified `focus-plugin.zip`. Its single connection must be `https://focus-mcp.stark-ai.de/mcp` with no authentication. Record the Git tag, SHA-256, deployment qualification and signed rollback beside the verified archive. The GitHub workflow prepares a draft release. After the maintainer publishes it, download the public asset and confirm its SHA-256 again.

1. In the OpenAI portal, create a **With MCP** draft and upload the verified ZIP. Complete the domain challenge and scan `format_text` and `open_reader`.
2. Provide five positive scenarios covering adaptive focus, exact-output preservation, Bionic Reading, opening selected text and changing Reader controls. Provide three negative scenarios covering invalid input, unrelated content and an unavailable backend. Use synthetic text in the walkthrough.
3. Record upload, scan, review and publication separately. Verify a fresh installation from the directory in ChatGPT after approval.
