# Bionic Reading changelog

## Unreleased

- Preserve reusable documents and chat-drafted handoffs in ordinary Markdown. Derive requested Bionic Reading views from that source and save a separate reading copy only when a formatted file is requested.
- Validate installer and host data without discarding unrelated JSON values, make asynchronous recovery explicit, and retain bounded host-version checks for timeouts and oversized output.
- Avoid the quadratic candidate reparse for long plain Markdown blocks while retaining full AST verification for complex inline syntax.

## 0.1.0

- Add Markdown prefix emphasis, a Pi display extension and personal-profile prompt setup, update, diagnosis and removal for Codex CLI, Claude Code and OpenCode.
