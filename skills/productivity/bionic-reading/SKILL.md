---
name: bionic-reading
license: Apache-2.0
metadata:
  category: productivity
  version: "0.1.7"
description: Enable, update, diagnose, or remove Bionic Reading prefix emphasis. Use when the user requests this reading preference for a supported coding agent or the current ChatGPT conversation through stark AI Focus.
---

# Bionic Reading

## Goal

Apply prefix emphasis as a bounded reading presentation preference without changing code, exact output, tools, or unrelated settings. Make no medical, accessibility, or reading-speed claim.

## When to use

Use this skill when the user asks to enable, update, diagnose, disable, or remove Bionic Reading for the current conversation or a supported local coding agent.

## When not to use

One-time reading or conversion of a specific passage follows the selected-text route in `focus-mode`. If that skill or its stark AI Focus Reader connection is unavailable, explain the missing requirement and keep the passage local. Do not invoke this preference for general Focus routing, exact/plain output, medical advice, or an unsupported host where the user did not request a manual prompt.

## Inputs to inspect

- Requested workflow: `setup`, `update`, `doctor`, or `uninstall`.
- Explicit target, machine, frontend, personal profile, and requested options.
- Trustworthy active-host/version evidence and the exact qualified runtime release.
- Existing ownership receipt, shadowing, drift, and project-level overrides.

## Workflow

### Workflows

- `setup`: enable or reconcile the preference.
- `update`: change owned options or advance an owned local installation.
- `doctor`: inspect the effective route without changing it.
- `uninstall`: remove only this preference's owned effects.

For a bare invocation, options request, or ambiguous intent, show all four workflows and ask the smallest necessary question. Reading this skill or asking for diagnosis never authorizes setup.

### Route selection

Reuse authorization already established in the conversation. Announce the selected route, target, and personal profile before any local write. An explicit target wins over executing-agent evidence. Never infer a target from the first installed binary, a model name, or a directory alone. Local v1 writes support personal user scope only; project files are read-only diagnostic context.

In ChatGPT Chat or Work with Focus available, apply [the packaged prompt](assets/fallback-prompt.md) only to subsequent ordinary prose in the current conversation. `uninstall` means disable this conversation preference, not uninstall Focus. This route needs no executor, package download, MCP call, memory write, account-setting write, or local receipt.

For conversational setup, use the requested ratio and minimum length, defaulting to 50% and three characters. Show a short prose preview. On update, change only the requested options and use them in the examples. On doctor, report the current mode, options and exclusions, and show a prose sample alongside an unchanged exact quotation. If earlier activation is no longer visible, report the mode as uncertain. On uninstall, end the conversation override and preserve the other Focus preferences.

For Pi, Codex CLI, Claude Code, or OpenCode on the connected local machine, consult [supported agents](references/supported-agents.md) and follow [the workflows](references/workflows.md). If the requested machine is not connected, or the host is unknown, provide the prompt and a precise manual handoff; report `manual-required` and do not claim settings changed.

Keep reusable documents, including handoffs drafted in chat, in ordinary Markdown. For a requested Bionic Reading version, retain the source and save a separate reading copy only if the user asks for a formatted file.

Preserve unrelated reading preferences. Exact/plain-output requests take precedence per response.

## Safety rules

- Reuse existing authorization, but announce the selected target and personal profile before writes.
- Never infer authority from an installed binary, model name, directory, or cloud home alone.
- Keep `doctor` and dry-run read-only after process start.
- Never write project scope, account-global ChatGPT settings, unrelated instructions, or another reading preference.
- Stop on unknown state schemas, ownership drift, pending recovery journals, escaping symlinks, or unqualified host versions.
- Do not claim host loading or observed behavior from configuration evidence alone.

## References

- [Supported agents](references/supported-agents.md)
- [Workflow details](references/workflows.md)
- [Canonical fallback prompt](assets/fallback-prompt.md)

## Scripts

No repository-relative script is required. Local workflows invoke one exact qualified `@stark-ai-de/bionic-reading` release. The ChatGPT conversation and manual routes use the packaged prompt without an executor.

## Output format

For local commands, report the structured receipt status, target, strategy, runtime and installation versions, changed paths, evidence limits, conflicts, and next actions. For ChatGPT conversation use plain language: active, disabled, or uncertain; current-conversation scope; selected options; and whether a preview was observed.

## Completion criteria

- The requested workflow completed for the selected route without touching unrelated state.
- Configuration, host-load, and observed-output evidence remain distinctly labeled.
- Any reload, fresh-session observation, manual handoff, partial cleanup, or recovery step is explicit.

## Failure modes

- Ambiguous target: show all four workflows and ask the smallest necessary question.
- Unknown or unqualified host: return a manual prompt without claiming application changes.
- Ownership drift or precedence conflict: preserve user content and report the exact conflict.
- Missing host executable during native removal: clean only safe owned files, retain ownership evidence, and report partial completion.
- Disconnected machine: provide a local handoff; never configure the cloud shell as a substitute.
