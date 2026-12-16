# Maintaining stark AI Developer

Edit [the descriptor](../source.json) and [its schema](../source.schema.json) here. The [listing source](../../../docs/listing/openai/stark-ai-developer.json) owns base copy. The selected profiles independently determine OpenAI identities, versions and connections. Canonical skill instructions and metadata live in [skills/](../../../skills/README.md). The [metadata MCP package](../../../packages/skill-metadata-mcp/README.md) owns the remote service.

## Generate and check distributions

- Run `pnpm run sync:agent-plugin` and `pnpm run validate:projections` for the fixed portable marketplace path.
- Use `pnpm run package:openai-plugin` for selected native archives and `pnpm run validate:openai` for the listing contract.
- Run `pnpm run package:claude-plugin` and `pnpm run validate:claude-plugin` for the native Claude package.
- Run `pnpm run sync:plugin-asset-bridges` after changing the original Composer artwork. `validate:plugin-sources` checks the old URL copies.
- Read the [evaluation map](../../../skill-evals/stark-ai-developer/README.md), [protected release workflow](../../../docs/publishing.md#release-process) and [dated portal handoffs](../../../docs/listing/openai/stark-ai-developer-first-publication.md).

## Update the SSH artifact

Producer source, library examples and native SSH/browser fixtures belong to the
[SSH repository](https://github.com/stark-ai-de/ssh-manager). To update the bundled
runtime, review the producer revision and artifact manifest digest, then run
`node scripts/ssh/import-artifact.mjs <runtime-directory> <reviewed-pin.json>`.
The pin JSON contains `version`, `sourceRepository`, `sourceCommit` and
`manifestSha256`; import verifies the entire payload before replacing it.
Regenerate projections and run the consumer validation after importing.
