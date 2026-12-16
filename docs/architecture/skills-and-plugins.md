# Skills and plugins

[Back to the ecosystem](README.md)

A public skill can be installed from the catalog without a plugin. Check the [public skills](../../skills/README.md) before installation. Candidates in the incubator may change and are excluded from standalone discovery.

```sh
npx skills@latest add stark-ai-de/agent-skills --skill openai-advertiser-api
```

- **Developer** bundles reviewed skills. **Developer Tools** adds a hosted metadata validator. Portable and Claude distributions include a pinned SSH artifact. The two ChatGPT editions do not include that local runtime.
- **Ads** can use connected MCP tools or direct API access with an authorized account. Installing instructions alone grants no account access.
- **Focus** combines reading preferences with a Reader service. The standalone preference and interactive Reader have separate prerequisites. The profile tree supplies both generated instructions and the Explorer.
- **Server Connector** uses onboarding specific to its connection flow. It has no separate setup skill in this catalog.

The target distribution model keeps one editable source per public skill, including references, licenses, and agent metadata. A plugin selects a reviewed revision. Updating the standalone skill need not change an installed plugin.
