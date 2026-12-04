# Workflow details

For local agents, select an exact published runtime version and pass the target explicitly. Never use floating `latest`, pass a desired version into an old installer, or treat stale qualification evidence as current observation.

```console
pnpm dlx @stark-ai-de/bionic-reading@<exact-version> setup --agent <pi|codex|claude-code|opencode> --scope user --dry-run --json
pnpm dlx @stark-ai-de/bionic-reading@<exact-version> setup --agent <target> --scope user --json
bionic-reading doctor --agent <target> --scope user --json
```

`setup` enables or reconciles. `update` runs the selected release's own assets while preserving owned preferences. `doctor` is read-only. `uninstall` removes only unchanged owned effects and retains evidence for residue.

Separate `runtimeVersion` from `installationVersion`. A `configured` receipt proves owned configuration only. Host loading and prose behavior require a fresh session or documented reload and direct observation. Report shadowing, partial cleanup, conflicts, and remaining actions exactly as returned.

When no qualified published release is available, present the packaged prompt verbatim and explain where the user can place conversational instructions in the observed host surface. Do not guess configuration paths. No registry access or filesystem mutation is required to display the fallback.

For an explicit manual CLI handoff, use `bionic-reading setup --agent cursor` or `bionic-reading setup --agent chatgpt`. The result supplies the prompt with the selected options. Doctor and uninstall describe the corresponding manual checks or removal steps. These commands do not configure a personal profile.
