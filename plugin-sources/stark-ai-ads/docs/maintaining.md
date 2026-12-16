# Maintaining Ads API by stark AI

Edit [the descriptor](../source.json), [its schema](../source.schema.json) and originals under [assets](../assets/). The [OpenAI Advertiser API skill](../../../skills/engineering-workflows/openai-advertiser-api/SKILL.md) owns the workflow. [Ads MCP](../../../packages/openai-ads-mcp/README.md) owns OAuth, persistence, tools and operations.

Run `pnpm run validate:ads-plugin` for archive tests and `pnpm run validate:ads-mcp` with a dedicated test database for the runtime. See [package and public submission instructions](../../../docs/listing/openai/stark-ai-ads.md#package-the-plugin) and the [protected release workflow](../../../docs/publishing.md#release-process).
