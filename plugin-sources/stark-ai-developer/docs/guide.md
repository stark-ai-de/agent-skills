# stark AI Developer user guide

Use reviewed skills for repository maintenance, planning and engineering work. Choose the ChatGPT skills listing, Developer Tools with metadata checks, or a local distribution with SSH management.

## Install

Choose the distribution and host below. For a single workflow, see [install a skill](../../../skills/README.md#install-a-skill).

### Install with ChatGPT

<!-- plugin-facts:developer-directory -->

[View the Developer listing](https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e)

<!-- /plugin-facts:developer-directory -->

Open the Developer listing and use the installation controls shown for your account. Check that ChatGPT identifies the installed listing as **stark AI Developer**. Start a chat and ask it to use Architecture Compass to outline a read-only repository review. The directory observation covers the listing only.

### Developer Tools

<!-- plugin-facts:tools-directory -->

[View the Developer Tools listing](https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8)

<!-- /plugin-facts:tools-directory -->

Open the **stark AI Developer Tools** listing in ChatGPT. Check the name in the installed plugin controls and confirm that the metadata connection is present. Try “Validate the skill metadata I provide” with a small sample you are comfortable sending. The publisher-operated metadata service processes the metadata you explicitly supply. It performs deterministic checks without uploading your repository.

### Install with Codex

Use Codex CLI 0.147.0 or later. From a terminal, add the repository marketplace and install its Developer plugin.

<!-- plugin-facts:codex-marketplace -->

```bash
codex plugin marketplace add stark-ai-de/agent-skills
codex plugin add stark-ai-developer@stark-ai-developer-local
```

<!-- /plugin-facts:codex-marketplace -->

Start Codex and check that Developer appears in the plugin list. Try a bundled skill with a read-only task. The [local SSH guide](local-ssh.md) covers the separate prerequisites and operator setup.

### Install with Claude Code

Use a repository checkout with the [pinned toolchain](../../../package.json) and [frozen dependencies](../../../CONTRIBUTING.md#validation). Build and validate the native package before loading it.

<!-- plugin-facts:claude-package -->

```bash
pnpm run package:claude-plugin
pnpm run validate:claude-plugin
```

<!-- /plugin-facts:claude-package -->

Extract that ZIP into its own empty directory, preserving `.claude-plugin/` and `.mcp.json`. Replace the path below with the directory containing `.claude-plugin/plugin.json` and validate it with your installed Claude CLI:

```bash
claude plugin validate "/absolute/path/to/extracted-plugin"
```

This native validation is a separate manual merge gate; record CLI version, OS, PR commit, ZIP SHA-256, exit code and warnings. Offline validation does not establish this native result.

After native validation succeeds, open a terminal in your project directory and load the extracted plugin for one session:

```bash
claude --plugin-dir "/absolute/path/to/extracted-plugin"
```

This [session-only loading route](https://code.claude.com/docs/en/plugins/create#load-a-plugin-for-one-session) makes the bundled skills and local SSH MCP connection available for that session. See [local SSH setup](local-ssh.md) for trust, capabilities and lifecycle.

Check that Claude lists the Developer skills in this session. Ask Architecture Compass to summarize the current project's architecture without editing files. If the plugin is missing, check the extracted directory and rerun native validation.

### Choose an installation scope

Open a terminal in your project and choose the command for your host in the [single-skill guide](../../../skills/README.md#install-a-skill). Install Architecture Compass in the project by default. Choose global installation only when you want the skill available across your user profile.

### Check Architecture Compass

Check that your agent lists Architecture Compass, then ask it to outline your project's architecture. If the skill is missing, confirm the host and scope. [Update the skill](../../../skills/README.md#update-a-skill) or remove it from the same scope through the host's skill manager.

### Agent Memory for Pi

Use a trusted project on Linux or WSL. Check `.pi/skills/` and `.agents/skills/` for existing copies and save local changes. Keep one copy per skill. From the project root, use the pinned installer to copy all four skills or keep just one name after `--skill`. Select **Project** and confirm the destination is `.pi/skills/`. Other installer versions can use the shared `.agents/skills/` directory.

<!-- plugin-facts:pi-collection -->

```bash
npx skills@1.5.23 add stark-ai-de/agent-skills --skill grepai-repo-setup codegraph-ast-grep hindsight-project-memory karakeep-knowledge -a pi --copy
```

<!-- /plugin-facts:pi-collection -->

Restart Pi and verify each loaded path. Check which client owns `/mcp` before registering a server. An extension can replace the built-in client. Preserve existing connections, keep secrets out of Git and verify each connection in a fresh session. Installing the skills leaves services, indexing, capture and write permissions unchanged.

### Prepare GrepAI for Pi

Choose an indexed repository or its exact registration in a shared GrepAI workspace. Confirm that the index excludes `.pi/` before starting a watcher.

### Check GrepAI in Pi

Follow the [GrepAI connection guide](../../../skills/engineering-workflows/grepai-repo-setup/references/standalone.md#pi-connection). Run an approved search in the selected project and compare a result with its source.

### Prepare CodeGraph for Pi

Check the approved project root, CodeGraph index, state directory and ast-grep executable.

### Check CodeGraph in Pi

Use the [CodeGraph setup guide](../../../skills/engineering-workflows/codegraph-ast-grep/references/setup-and-mcp-config.md#pi). Trace a known caller with an explicit `projectPath` and confirm the call with ast-grep.

### Prepare Hindsight for Pi

Choose an approved project memory bank. Local setup requires Python 3.11+, Docker Compose and Ollama.

### Check Hindsight in Pi

Follow the [Hindsight quickstart](../../../skills/engineering-workflows/hindsight-project-memory/references/linux-quickstart.md#connect-a-client) and recall a known decision from the approved bank. Session capture requires separate opt-in.

### Prepare Karakeep for Pi

Use the official Karakeep MCP server and a private read credential. Check for an existing connection before adding one.

### Check Karakeep in Pi

Follow the [Karakeep connection guide](../../../skills/engineering-workflows/karakeep-knowledge/references/mcp.md#pi). Find a saved bookmark, read its content by ID and confirm the original URL.

### Standalone skill bundles

The native package is optional when you only want the standalone skills. These explicit commands install the named bundle globally. Omit `-g` for project-local scope.

#### Install the Codex bundle

<!-- plugin-facts:codex-bundle -->

```bash
npx skills@latest add stark-ai-de/agent-skills --skill codex-memory-curator codex-spec-interviewer animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a codex -y
```

<!-- /plugin-facts:codex-bundle -->

#### Install the Cursor bundle

<!-- plugin-facts:cursor-bundle -->

```bash
npx skills@latest add stark-ai-de/agent-skills --skill cursor-memory-curator animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a cursor -y
```

<!-- /plugin-facts:cursor-bundle -->

#### Install the Claude Code bundle

<!-- plugin-facts:claude-bundle -->

```bash
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a claude-code -y
```

<!-- /plugin-facts:claude-bundle -->

### Install the full public catalog for one host

These commands include every public portable skill and the named host's runtime workflows. Choose the line for your host. Omit `-g` to install in the current project.

<!-- plugin-facts:full-catalog -->

```bash
npx skills@latest add stark-ai-de/agent-skills --skill codex-memory-curator codex-spec-interviewer animated-readme-logo architecture-compass architecture-zoom bionic-reading code-quality codegraph-ast-grep drawio-diagrams focus-mode grepai-repo-setup hindsight-project-memory jev-capability-advisor karakeep-knowledge openai-advertiser-api telegram-serverless visual-reports -g -a codex -y
npx skills@latest add stark-ai-de/agent-skills --skill cursor-memory-curator cursor-spec-interviewer animated-readme-logo architecture-compass architecture-zoom bionic-reading code-quality codegraph-ast-grep drawio-diagrams focus-mode grepai-repo-setup hindsight-project-memory jev-capability-advisor karakeep-knowledge openai-advertiser-api telegram-serverless visual-reports -g -a cursor -y
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator claude-spec-interviewer animated-readme-logo architecture-compass architecture-zoom bionic-reading code-quality codegraph-ast-grep drawio-diagrams focus-mode grepai-repo-setup hindsight-project-memory jev-capability-advisor karakeep-knowledge openai-advertiser-api telegram-serverless visual-reports -g -a claude-code -y
```

<!-- /plugin-facts:full-catalog -->

## Update or remove

Manage directory installs in ChatGPT. In Codex, use the plugin manager to update or disable the marketplace plugin. Claude's source-built route loads the plugin for one session. Start a new session without the plugin directory to stop loading it. Follow the [standalone update guide](../../../skills/README.md#update-a-skill) for individual skills.

If a skill is missing, verify the host, install scope and selected distribution. For local SSH startup, credentials or host trust, use the [SSH lifecycle guide](local-ssh.md).
