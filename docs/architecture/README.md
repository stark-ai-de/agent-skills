# stark AI ecosystem

<!-- Generated from catalog/ecosystem.json and public manifests. Run pnpm run sync:ecosystem. -->

[Interactive map](https://stark-ai-de.github.io/agent-skills/ecosystem/) · [Skills and plugins](skills-and-plugins.md) · [Distribution](distribution.md) · [Shared packages](shared-packages.md)

Arrows point from a dependency to its consumer. Solid lines show source, included content and runtime dependencies. Dotted lines distinguish CI, optional integrations, references and plans. A listing URL identifies a catalog entry. It does not attest approval or availability in every account.

```mermaid
flowchart LR
  n_agent-skills["agent-skills · Repository"]
  n_shared["shared-packages · Planned"]
  n_quality-source["servrox/code-quality · Repository"]
  n_ssh["ssh-manager · Repository"]
  n_draw-site["drawio-diagrams · Website"]
  n_preview["agent-skills-preview · Website"]
  n_analytics["codex-analytics · Repository"]
  n_mgdga["mgdga · Repository"]
  n_profile["Organization profile · Website"]
  n_quality["@servrox/code-quality · Package"]
  n_old-oauth["@servrox/mcp-oauth · Package"]
  n_oauth["@stark-ai-de/mcp-oauth · Planned"]
  n_ui["@stark-ai-de/mcp-ui · Planned"]
  n_bionic["@stark-ai-de/bionic-reading · Package"]
  n_ssh-lib["@stark-ai/ssh-manager · Package"]
  n_ssh-runtime["@stark-ai/ssh-manager-runtime · Package"]
  n_ssh-mcp["@stark-ai/ssh-manager-mcp · MCP service"]
  n_metadata["Skill Metadata MCP · MCP service"]
  n_ads-server["Ads MCP · MCP service"]
  n_reader["Focus MCP · MCP service"]
  n_gateway["Connector gateway · MCP service"]
  n_dev-skills["Developer skills · Skill bundle"]
  n_quality-skill["code-quality · Skill"]
  n_draw["drawio-diagrams · Skill"]
  n_advertiser["openai-advertiser-api · Skill"]
  n_profiles["Focus Auto rules · Skill data"]
  n_focus-mode["focus-mode · Skill"]
  n_reading["bionic-reading · Skill"]
  n_developer["stark AI Developer · Plugin"]
  n_tools["stark AI Developer Tools · Plugin"]
  n_ads["Ads API by stark AI · Plugin"]
  n_focus["stark AI Focus · Plugin"]
  n_connector["Server Connector · Plugin"]
  n_setup["Connection setup · Onboarding"]
  n_portable["Developer local editions · Distribution"]
  n_standalone["Standalone installs · Distribution"]
  n_catalog["Skills catalog · Website"]
  n_showcase["UI Storybook · Planned"]
  n_explorer["Focus Explorer · Website"]
  n_quality-tools["Quality toolchain · External"]
  n_sdk-ui["OpenAI Apps SDK UI · External"]
  n_sdk["MCP SDK · External"]
  n_oidc["oidc-provider · External"]
  n_postgres["PostgreSQL · External"]
  n_ads-api["Advertiser API · External"]
  n_quality -.->|Build / CI| n_agent-skills
  n_quality -.->|Planned CI| n_shared
  n_draw -.->|Reference| n_draw-site
  n_agent-skills -.->|Build / CI| n_preview
  n_agent-skills -.->|Reference| n_profile
  n_quality-source -->|Source| n_quality
  n_quality-tools -.->|Build / CI| n_quality
  n_oidc -->|Runtime| n_old-oauth
  n_postgres -->|Runtime| n_old-oauth
  n_shared -.->|Planned| n_oauth
  n_oidc -.->|Planned| n_oauth
  n_postgres -.->|Planned| n_oauth
  n_old-oauth -.->|Reference| n_oauth
  n_shared -.->|Planned| n_ui
  n_sdk-ui -.->|Planned| n_ui
  n_agent-skills -->|Source| n_bionic
  n_shared -.->|Planned| n_bionic
  n_ssh -->|Source| n_ssh-lib
  n_ssh-lib -->|Runtime| n_ssh-runtime
  n_ssh-runtime -->|Runtime| n_ssh-mcp
  n_sdk -->|Runtime| n_ssh-mcp
  n_agent-skills -->|Source| n_metadata
  n_sdk -->|Runtime| n_metadata
  n_sdk -->|Runtime| n_ads-server
  n_postgres -->|Runtime| n_ads-server
  n_ads-api -->|Runtime| n_ads-server
  n_oauth -.->|Planned| n_ads-server
  n_ui -.->|Planned| n_ads-server
  n_quality -.->|Build / CI| n_ads-server
  n_sdk -->|Runtime| n_reader
  n_sdk-ui -->|Runtime| n_reader
  n_bionic -->|Runtime| n_reader
  n_ui -.->|Planned| n_reader
  n_quality -.->|Build / CI| n_reader
  n_explorer -->|Included| n_reader
  n_sdk -->|Runtime| n_gateway
  n_sdk-ui -->|Runtime| n_gateway
  n_postgres -->|Runtime| n_gateway
  n_oidc -->|Runtime| n_gateway
  n_old-oauth -->|Runtime| n_gateway
  n_quality -.->|Build / CI| n_gateway
  n_oauth -.->|Planned| n_gateway
  n_ui -.->|Planned| n_gateway
  n_agent-skills -->|Source| n_dev-skills
  n_quality-skill -->|Included| n_dev-skills
  n_draw -->|Included| n_dev-skills
  n_quality -.->|Build / CI| n_dev-skills
  n_quality -.->|Reference| n_quality-skill
  n_agent-skills -->|Source| n_advertiser
  n_ads-api -->|Runtime| n_advertiser
  n_ads-server -.->|Optional| n_advertiser
  n_agent-skills -->|Source| n_profiles
  n_agent-skills -->|Source| n_focus-mode
  n_profiles -.->|Build / CI| n_focus-mode
  n_reader -.->|Optional| n_focus-mode
  n_agent-skills -->|Source| n_reading
  n_bionic -.->|Optional| n_reading
  n_dev-skills -->|Included| n_developer
  n_dev-skills -->|Included| n_tools
  n_metadata -->|Runtime| n_tools
  n_advertiser -->|Included| n_ads
  n_ads-server -->|Runtime| n_ads
  n_reading -->|Included| n_focus
  n_focus-mode -->|Included| n_focus
  n_reader -->|Runtime| n_focus
  n_setup -->|Included| n_connector
  n_gateway -->|Runtime| n_connector
  n_dev-skills -->|Included| n_portable
  n_ssh-mcp -->|Included| n_portable
  n_agent-skills -->|Source| n_standalone
  n_advertiser -->|Included| n_standalone
  n_dev-skills -->|Included| n_standalone
  n_reading -->|Included| n_standalone
  n_focus-mode -->|Included| n_standalone
  n_agent-skills -.->|Build / CI| n_catalog
  n_quality -.->|Build / CI| n_catalog
  n_bionic -.->|Planned| n_catalog
  n_ui -.->|Planned| n_showcase
  n_profiles -.->|Build / CI| n_explorer
  n_ui -.->|Planned| n_explorer
```

## Product dependencies

The matrix includes dependencies reached through a bundled skill or service. When an input has several relationship types, all are listed. Build tools run during development. A blank cell means no relationship is recorded at this level. The graph above also covers tooling and library internals.

| Input | stark AI Developer | stark AI Developer Tools | Ads API by stark AI | stark AI Focus | Server Connector | Developer local editions | Standalone installs | Skills catalog |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| agent-skills | Source | Source | Source | Source |  | Source | Source | Build / CI |
| @servrox/code-quality | Build / CI, Reference | Build / CI, Reference | Build / CI | Build / CI | Build / CI | Build / CI, Reference | Build / CI, Reference | Build / CI |
| @servrox/mcp-oauth |  |  |  |  | Runtime |  |  |  |
| @stark-ai-de/mcp-oauth |  |  | Planned |  | Planned |  |  |  |
| @stark-ai-de/mcp-ui |  |  | Planned | Planned | Planned |  |  |  |
| @stark-ai-de/bionic-reading |  |  |  | Runtime, Optional |  |  | Optional | Planned |
| @stark-ai/ssh-manager-runtime |  |  |  |  |  | Runtime |  |  |
| @stark-ai/ssh-manager-mcp |  |  |  |  |  | Included |  |  |
| Skill Metadata MCP |  | Runtime |  |  |  |  |  |  |
| Ads MCP |  |  | Runtime, Optional |  |  |  | Optional |  |
| Focus MCP |  |  |  | Runtime, Optional |  |  | Optional |  |
| Connector gateway |  |  |  |  | Runtime |  |  |  |
| Developer skills | Included | Included |  |  |  | Included | Included |  |
| code-quality | Included | Included |  |  |  | Included | Included |  |
| drawio-diagrams | Included | Included |  |  |  | Included | Included |  |
| openai-advertiser-api |  |  | Included |  |  |  | Included |  |
| Focus Auto rules |  |  |  | Build / CI |  |  | Build / CI |  |
| focus-mode |  |  |  | Included |  |  | Included |  |
| bionic-reading |  |  |  | Included |  |  | Included |  |
| Connection setup |  |  |  |  | Included |  |  |  |
| Focus Explorer |  |  |  | Included |  |  |  |  |
| OpenAI Apps SDK UI |  |  |  | Runtime | Runtime |  |  |  |
| MCP SDK |  | Runtime | Runtime | Runtime | Runtime | Runtime |  |  |
| oidc-provider |  |  |  |  | Runtime |  |  |  |
| PostgreSQL |  |  | Runtime |  | Runtime |  |  |  |
| Advertiser API |  |  | Runtime |  |  |  | Runtime |  |

## Public directory

- **[agent-skills](https://github.com/stark-ai-de/agent-skills)** · Repository · Public · Apache-2.0 — Source for public skills, the catalog and Developer editions.
- **shared-packages** · Repository · Planned — One workspace for independently versioned libraries.
- **[servrox/code-quality](https://github.com/servrox/code-quality)** · Repository · Public · Apache-2.0 — Shared JavaScript and TypeScript checks.
- **[ssh-manager](https://github.com/stark-ai-de/ssh-manager)** · Repository · Public · Apache-2.0 — Library, local runtime and MCP adapter.
- **[drawio-diagrams](https://github.com/stark-ai-de/drawio-diagrams)** · Website · Public · Apache-2.0 — Companion website for the Draw.io skill.
- **[agent-skills-preview](https://github.com/stark-ai-de/agent-skills-preview)** · Website · Public · Unspecified — Opt-in previews of a specific pull request revision.
- **[codex-analytics](https://github.com/stark-ai-de/codex-analytics)** · Repository · Placeholder · Unspecified — Independent dashboard project with a README only.
- **[mgdga](https://github.com/stark-ai-de/mgdga)** · Repository · Public · Unspecified — Talk materials and hands-on examples for developers.
- **[Organization profile](https://github.com/stark-ai-de/.github)** · Website · Public · Unspecified — The public GitHub profile links to the skills catalog.
- **[@servrox/code-quality](https://www.npmjs.com/package/@servrox/code-quality)** · Package · Public · Apache-2.0 · Catalog lockfile · 0.3.0 — Development checks for formatting, lint, unused code, duplication and architecture.
- **[@servrox/mcp-oauth](https://www.npmjs.com/package/@servrox/mcp-oauth)** · Package · Public · Apache-2.0 — Published OAuth library. Consumers pin the package and verify its integrity.
- **@stark-ai-de/mcp-oauth** · Package · Planned — Shared storage and grant checks with product-specific authorization policies.
- **@stark-ai-de/mcp-ui** · Package · Planned — Shared controls for consent forms, connection management and widgets.
- **@stark-ai-de/bionic-reading** · Package · Workspace — Reading engine and installer. Public registry distribution is planned.
- **@stark-ai/ssh-manager** · Package · Public — SSH management library.
- **@stark-ai/ssh-manager-runtime** · Package · Public — Local SSH API and terminal viewer.
- **@stark-ai/ssh-manager-mcp** · MCP service · Public — Local adapter included only in supported distributions.
- **Skill Metadata MCP** · MCP service · Public — Validates explicitly supplied metadata for the Developer Tools edition.
- **Ads MCP** · MCP service · Integration — Account-scoped access to the Advertiser API.
- **Focus MCP** · MCP service · Integration — Provides the interactive Reader and formatting tools.
- **Connector gateway** · MCP service · Integration — Manages approved tools and connection grants.
- **Developer skills** · Skill bundle · Public — Reviewed skill set shared across Developer editions.
- **[code-quality](https://github.com/stark-ai-de/agent-skills/blob/main/skills/engineering-workflows/code-quality/SKILL.md)** · Skill · Public — Guides adoption of the quality tool in a project.
- **[drawio-diagrams](https://github.com/stark-ai-de/agent-skills/blob/main/skills/engineering-workflows/drawio-diagrams/SKILL.md)** · Skill · Public — Create editable diagrams and exports.
- **[openai-advertiser-api](https://github.com/stark-ai-de/agent-skills/blob/main/skills/engineering-workflows/openai-advertiser-api/SKILL.md)** · Skill · Public — Use the API directly or use connected Ads tools when available.
- **Focus Auto rules** · Skill data · Public — One decision tree feeds the skill instructions and Explorer.
- **[focus-mode](https://github.com/stark-ai-de/agent-skills/blob/main/skills/productivity/focus-mode/SKILL.md)** · Skill · Public — Presentation profiles with optional Reader operations.
- **[bionic-reading](https://github.com/stark-ai-de/agent-skills/blob/main/skills/productivity/bionic-reading/SKILL.md)** · Skill · Public — Reading preference with a prompt fallback when the installer is unavailable.
- **[stark AI Developer](https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e)** · Plugin · Listing — Skills-only ChatGPT edition.
- **[stark AI Developer Tools](https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8)** · Plugin · Listing — Developer skills plus remote metadata validation.
- **Ads API by stark AI** · Plugin · Integration — Combine advertiser workflows with account-bound MCP operations.
- **stark AI Focus** · Plugin · Integration — Reading and presentation workflows with a selected-text Reader.
- **[Server Connector](https://wrapper-mcp.stark-ai.de)** · Plugin · Integration — Connect an API-key MCP endpoint and select individual tools.
- **Connection setup** · Onboarding · Bundled — Guides the user through the Connector consent page.
- **Developer local editions** · Distribution · Public — Portable and Claude editions include the reviewed SSH artifact.
- **[Standalone installs](https://stark-ai-de.github.io/agent-skills/skills/)** · Distribution · Public — Install public skills independently of the plugin release schedule.
- **[Skills catalog](https://stark-ai-de.github.io/agent-skills/)** · Website · Public — Browse skills, installation paths and product listings.
- **UI Storybook** · Website · Planned — Visual examples for shared components and complete flows.
- **Focus Explorer** · Website · Integration — Explore the same rules used by Focus Mode.
- **Quality toolchain** · External · Public — Ultracite, Oxlint, Oxlint Type-Aware, Oxfmt, Knip, jscpd and dependency-cruiser.
- **[OpenAI Apps SDK UI](https://github.com/openai/apps-sdk-ui)** · External · Public · MIT — Official components and styles for ChatGPT interfaces.
- **[MCP SDK](https://github.com/modelcontextprotocol/typescript-sdk)** · External · Public — Protocol implementation used by the servers.
- **[oidc-provider](https://www.npmjs.com/package/oidc-provider)** · External · Public — OAuth protocol implementation.
- **[PostgreSQL](https://www.postgresql.org/)** · External · Public — Durable grant and account data.
- **Advertiser API** · External · Public — Account-authorized advertising operations.

## Bundled skills

- **Developer skills** — `codex-memory-curator`, `codex-spec-interviewer`, `animated-readme-logo`, `architecture-compass`, `architecture-zoom`, `code-quality`, `codegraph-ast-grep`, `drawio-diagrams`, `telegram-serverless`, `karakeep-knowledge`, `jev-capability-advisor`, `visual-reports`
- **Ads API by stark AI** — `openai-advertiser-api`
- **stark AI Focus** — `bionic-reading`, `focus-mode`
