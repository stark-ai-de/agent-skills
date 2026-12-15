<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="site/public/logo-dark.png" />
    <img src="site/public/logo.png" alt="stark AI" width="96" />
  </picture>
</p>

# Agent Skills & Plugins by stark AI

Reusable skills and plugins for development workflows, focused reading and OpenAI Ads operations. Choose a plugin for a complete workflow, or install an individual skill in a compatible coding agent.

[Explore plugins](https://stark-ai-de.github.io/agent-skills/plugins/) · [Browse skills](https://stark-ai-de.github.io/agent-skills/skills/) · [Releases](https://github.com/stark-ai-de/agent-skills/releases)

[![Release](https://img.shields.io/github/v/release/stark-ai-de/agent-skills?color=brightgreen)](https://github.com/stark-ai-de/agent-skills/releases)
[![Validate](https://github.com/stark-ai-de/agent-skills/actions/workflows/validate.yml/badge.svg)](https://github.com/stark-ai-de/agent-skills/actions/workflows/validate.yml)
[![skills.sh](https://skills.sh/b/stark-ai-de/agent-skills)](https://www.skills.sh/stark-ai-de/agent-skills)

## Choose a plugin

<!-- plugin-facts:products -->

| Plugin                                                            | Choose                                                                                              |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [stark AI Developer](plugin-sources/stark-ai-developer/README.md) | stark AI Developer · Harness-first toolkit<br>stark AI Developer Tools · Skills and metadata checks |
| [stark AI Focus](plugin-sources/stark-ai-focus/README.md)         | stark AI Focus · Adaptive replies and Reader                                                        |
| [Ads API by stark AI](plugin-sources/stark-ai-ads/README.md)      | Ads API by stark AI · OpenAI Ads API integration                                                    |
| [Individual skills](skills/README.md)                             | One workflow with explicit host and installation scope                                              |

<!-- /plugin-facts:products -->

[Open stark AI Focus in ChatGPT](https://chatgpt.com/plugins/plugin_asdk_app_6b12116230508191b9ad4468141a5286) · [Focus guide](plugin-sources/stark-ai-focus/docs/guide.md)

## Install for your host

[Choose a host on the catalog site](https://stark-ai-de.github.io/agent-skills/install/).

| Host        | Start here                                                                                                                                                                                                                                                  |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatGPT     | [Developer and Developer Tools](plugin-sources/stark-ai-developer/docs/guide.md#install-with-chatgpt), [Focus](plugin-sources/stark-ai-focus/docs/guide.md#install-with-chatgpt), [Ads API](plugin-sources/stark-ai-ads/docs/guide.md#install-with-chatgpt) |
| Codex       | [Repository marketplace](plugin-sources/stark-ai-developer/docs/guide.md#install-with-codex) or [one skill](skills/README.md#install-a-skill)                                                                                                               |
| Claude Code | [Native package](plugin-sources/stark-ai-developer/docs/guide.md#install-with-claude-code) or [one skill](skills/README.md#install-a-skill)                                                                                                                 |
| Cursor      | [Standalone skills](skills/README.md#install-a-skill)                                                                                                                                                                                                       |
| pi          | [Hindsight Project Memory](skills/engineering-workflows/hindsight-project-memory/SKILL.md) on Linux or WSL                                                                                                                                                  |

## Start with one skill

List the public skills and install Architecture Compass in the current project.

```bash
npx skills@latest add stark-ai-de/agent-skills --list
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass
```

For a complete host-specific set, see [install the full public catalog](plugin-sources/stark-ai-developer/docs/guide.md#install-the-full-public-catalog-for-one-host).

See [installation and update scopes](skills/README.md#install-a-skill) and [Search, orchestration and memory](docs/search-orchestration-memory.md) for the separate GrepAI, Greppy and Hindsight roles.

## Repository map

| Path                                                                   | Owner                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------ |
| [plugin-sources/](plugin-sources/README.md)                            | Editable plugin family descriptors, artwork and guides |
| [skills/](skills/README.md) and [incubator/skills/](incubator/skills/) | Canonical public skills and candidate skills           |
| [packages/](docs/services.md)                                          | Runtime, UI and deployment owners                      |
| [plugins/](plugins/README.md)                                          | Generated portable installation target                 |
| [skill-evals/](skill-evals/README.md)                                  | Evaluation and promotion evidence                      |
| [site/](site/)                                                         | Astro catalog and documentation                        |

## Contributing and maintenance

Start with [Contributing](CONTRIBUTING.md), then find the [source owner](plugin-sources/README.md), [validation commands](docs/validation.md) and [release workflow](docs/publishing.md#release-process). See [product planning](docs/specs/architecture-zoom-orchestration-spec.md) for coordinated workflows.

## Support and license

[Support](https://stark-ai-de.github.io/agent-skills/support/) · [Security](SECURITY.md) · [Apache-2.0](LICENSE)

## Previous README sections

### Choose a product

See [Choose a plugin](#choose-a-plugin).

### Quick start

See [Start with one skill](#start-with-one-skill).

### Choose between search, orchestration and memory

See [Search, orchestration and memory](docs/search-orchestration-memory.md).

### Check for updates

See [Update a skill](skills/README.md#update-a-skill).

### Install the portable Codex plugin

See [Install with Codex](plugin-sources/stark-ai-developer/docs/guide.md#install-with-codex).

### Local SSH management

See [Local SSH management](plugin-sources/stark-ai-developer/docs/local-ssh.md).

### Choose a skill

See the [public skill catalog](skills/README.md).

### New in the catalog: Telegram Serverless

See [Telegram Serverless](skills/engineering-workflows/telegram-serverless/SKILL.md).

### Jev Capability Advisor

See [Jev Capability Advisor](skills/skill-maintenance/jev-capability-advisor/SKILL.md).

### How the catalog works

See the [repository map](#repository-map).

### Development

See [Contributing](CONTRIBUTING.md).

### Documentation

See [Contributing and maintenance](#contributing-and-maintenance).

### Compatibility and safety

See the [host entries](#install-for-your-host) and [security policy](SECURITY.md).

### License

See [Apache-2.0](LICENSE).

### Coordinated product planning

See [product planning](docs/specs/architecture-zoom-orchestration-spec.md).
