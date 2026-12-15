# Workflow details

For local agents, verify an exact published runtime version against its compatibility record for the selected host. The skill version does not identify a runtime release. If you cannot verify a matching release, use the [packaged prompt](../assets/fallback-prompt.md) without running an installer.

For these shell examples, set `VERSION` to the verified version and `TARGET` to the requested agent (`pi`, `codex`, `claude-code` or `opencode`). Run only the authorized step. Use the same exact release for diagnosis. For an update, verify the new release before changing `VERSION`.

```bash
pnpm dlx "@stark-ai-de/bionic-reading@${VERSION:?}" setup --agent "${TARGET:?}" --scope user --dry-run --json
pnpm dlx "@stark-ai-de/bionic-reading@${VERSION:?}" setup --agent "${TARGET:?}" --scope user --json
pnpm dlx "@stark-ai-de/bionic-reading@${VERSION:?}" doctor --agent "${TARGET:?}" --scope user --json
```

`setup` enables or reconciles. `update` runs the selected release's own assets while preserving owned preferences. `doctor` is read-only. `uninstall` removes only unchanged owned effects and retains evidence for residue.

Separate `runtimeVersion` from `installationVersion`. A `configured` receipt proves owned configuration only. Host loading and prose behavior require a fresh session or documented reload and direct observation. Report shadowing, partial cleanup, conflicts, and remaining actions exactly as returned.

When no qualified published release is available, present the packaged prompt verbatim and explain where the user can place conversational instructions in the observed host surface. Do not guess configuration paths. No registry access or filesystem mutation is required to display the fallback.

For an explicit manual CLI handoff, use `pnpm dlx "@stark-ai-de/bionic-reading@${VERSION:?}" setup --agent cursor` or replace `cursor` with `chatgpt`. The result supplies the prompt with the selected options. Doctor and uninstall describe the corresponding manual checks or removal steps. These commands do not configure a personal profile.
