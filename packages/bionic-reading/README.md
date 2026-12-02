# @stark-ai/bionic-reading

Portable Bionic Reading preference runtime and installer for Pi, Codex CLI, Claude Code, and OpenCode. Prefix emphasis is a presentation preference; this project makes no medical or reading-speed claim.

The CLI has four persistent workflows: `setup`, `update`, `doctor`, and `uninstall`. `prompt` prints the shared best-effort prompt without changing a host. Local installations support personal profiles only.

Use an exact qualified release:

```console
bionic-reading setup --agent codex --scope user --dry-run --json
bionic-reading setup --agent codex --scope user --json
bionic-reading doctor --agent codex --scope user --json
```

Planning and diagnosis are read-only. Receipts separate configuration evidence from host loading and observed output. Pi is the native renderer route; other clients use prompt integrations with best-effort model compliance.
