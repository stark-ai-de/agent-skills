# Shared software

[Back to the ecosystem](README.md)

| Library                 | Current role                                            | Target contract                                                                                                                                                      |
| ----------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@servrox/code-quality` | Development and CI checks                               | Keep project-specific configuration with each consumer. The code-quality skill helps people adopt the tool.                                                          |
| SSH Manager             | Separately maintained library, runtime and MCP adapter  | Keep the local artifact pinned by revision and manifest digest.                                                                                                      |
| MCP OAuth               | The first package is published as `@servrox/mcp-oauth`. | Verify source and compatibility before adopting the planned organizational package. Services retain their own scopes, authorization decisions, credentials and data. |
| MCP UI                  | Existing interfaces use several rendering approaches.   | Share accessible controls and flows built on OpenAI Apps SDK UI, with separate widget and server-rendered entry points.                                              |
| Bionic Reading          | Workspace runtime and installer                         | Retain CLI and host adapters. A browser-safe export can serve the catalog demo without importing installer code.                                                     |

The planned package workspace uses independent releases. Only link a new distribution after verifying its registry identity and contents. The [matrix](README.md#product-dependencies) separates build tooling from features used at runtime.
