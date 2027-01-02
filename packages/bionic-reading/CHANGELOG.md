# Bionic Reading changelog

## Unreleased

- Add a read-only `format` CLI command for rendering Markdown from standard input or one file with human-readable Markdown output or a structured JSON receipt.
- Preserve reusable documents and chat-drafted handoffs in ordinary Markdown. Derive requested Bionic Reading views from that source and save a separate reading copy only when a formatted file is requested.
- Validate installer and host data without discarding unrelated JSON values, make asynchronous recovery explicit, and retain bounded host-version checks for timeouts and oversized output.

## 0.1.0

- Add Markdown prefix emphasis, a Pi display extension and personal-profile prompt setup, update, diagnosis and removal for Codex CLI, Claude Code and OpenCode.
