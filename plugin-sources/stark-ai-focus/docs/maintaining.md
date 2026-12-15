# Maintaining stark AI Focus

Edit the [source descriptor](../source.json), [schema](../source.schema.json) and artwork in this home. The public [Focus Mode](../../../skills/productivity/focus-mode/SKILL.md) and [Bionic Reading](../../../skills/productivity/bionic-reading/SKILL.md) instructions also support standalone installation. The Focus Auto decision tree owns routing. The [Bionic Reading package](../../../packages/bionic-reading/README.md) owns the shared formatter, the [Explorer](../../../packages/focus-explorer/README.md) owns its static UI, and [Focus MCP](../../../packages/focus-mcp/README.md) owns the Reader service and hosting evidence.

Use `pnpm run validate:focus-plugin` and `pnpm run validate:focus-mcp` for their respective contracts. See [candidate packaging and release qualification](../../../docs/listing/openai/stark-ai-focus.md#candidate-packaging) and the [protected release workflow](../../../docs/publishing.md#release-process).
