---
name: bionic-reading
metadata:
  internal: true
description: Enable, update, diagnose, or remove Bionic Reading prefix emphasis for a supported coding agent or the current ChatGPT conversation.
---

# Bionic Reading

Use prefix emphasis as a reading presentation preference. Make no medical, accessibility, or reading-speed claim.

## Workflows

- `setup`: enable or reconcile the preference.
- `update`: change owned options or advance an owned local installation.
- `doctor`: inspect the effective route without changing it.
- `uninstall`: remove only this preference's owned effects.

For a bare invocation, options request, or ambiguous intent, show all four workflows and ask the smallest necessary question. Reading this skill or asking for diagnosis never authorizes setup.

## Route selection

Reuse authorization already established in the conversation. Announce the selected route, target, and personal profile before any local write. An explicit target wins over executing-agent evidence. Never infer a target from the first installed binary, a model name, or a directory alone. Local v1 writes support personal user scope only; project files are read-only diagnostic context.

In ChatGPT Web with Focus available, apply [the packaged prompt](assets/fallback-prompt.md) only to subsequent ordinary prose in the current conversation. `uninstall` means disable this conversation preference, not uninstall Focus. A selected-text Reader request uses Focus's separate Reader route and does not enable this preference. This route needs no executor, package download, MCP call, memory write, account-setting write, or local receipt.

For Pi, Codex CLI, Claude Code, or OpenCode on the connected local machine, consult [supported agents](references/supported-agents.md) and follow [the workflows](references/workflows.md). If the requested machine is not connected, or the host is unknown, provide the prompt and a precise manual handoff; report `manual-required` and do not claim settings changed.

Preserve unrelated reading preferences. Exact/plain-output requests take precedence per response.
