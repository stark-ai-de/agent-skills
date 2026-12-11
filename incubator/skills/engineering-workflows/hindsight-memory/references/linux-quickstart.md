# Linux and WSL quickstart

Use this route for a fresh, local installation with Docker Compose, Python 3.11+,
Git, Ollama and [sparfenyuk/mcp-proxy](https://github.com/sparfenyuk/mcp-proxy/tree/v0.10.0).
Run the client and service inside Linux or WSL with Docker host networking in that environment. Review any existing service or
port owner before starting a new instance.
Ollama must already be running with the approved generative model and `bge-m3`
available. Resolve missing models through the existing owner before continuing.
The pi commands and extension events below were reviewed against
[pi 1.5.2](https://github.com/earendil-works/pi/tree/v1.5.2/packages/coding-agent);
qualify the installed client version before enabling capture.

## Prepare a private service

1. From a checkout, copy the incubator skill into the host’s local skills directory.
2. Set `skill_dir` to the absolute installed skill directory and `model` to the approved local generative model, then run the following in a shell. The initializer creates mode-0600 settings and refuses to replace an existing environment. The Compose file uses durable named volumes and a loopback listener. The replacement for `@CODEX@` is a file for the unused optional login profile.

   ```bash
   python3 "$skill_dir/scripts/initialize.py" --provider ollama --model "$model"
   config_dir="$HOME/.config/hindsight-memory"
   runtime_env="$config_dir/runtime.env"
   compose_file="$config_dir/compose.yaml"
   python3 - "$skill_dir" "$runtime_env" "$compose_file" <<'PY'
   import json
   import sys
   from pathlib import Path

   skill, runtime, output = (Path(value).expanduser().resolve() for value in sys.argv[1:])
   replacements = {
       "@COMPOSE_PROJECT@": "hindsight-memory",
       "@RUNTIME_ENV@": str(runtime),
       "@POLICY@": str(skill / "scripts/private_policy.py"),
       "@CODEX@": sys.executable,
   }
   text = (skill / "assets/compose.yaml").read_text()
   for marker, value in replacements.items():
       text = text.replace(f'"{marker}"', json.dumps(value.replace("$", "$$")))
   with output.open("x") as stream:
       stream.write(text)
   output.chmod(0o600)
   PY
   docker compose -f "$compose_file" config --quiet
   docker compose -f "$compose_file" up -d hindsight
   ```

3. Create `"$config_dir/workspace.json"` from `assets/workspace.example.json` with mode 0600. Preserve any existing policy. Set the exact accepted roots, exclusions, source session roots and private state directory. Set `runtimeEnv`, `privatePolicyFile` and `container` to the rendered instance's actual values. Set `embeddingDigest` and `generativeDigest` to the full digests of the selected models from the local Ollama `/api/tags`. Record the approved processing scope in `consent` (with `status: recorded`) and set `enabled: true` once that scope is accepted. For manually requested memory in one project use `assets/project.example.json` and [project enablement](setup.md#project-enablement) instead.
4. With `workspace_policy="$config_dir/workspace.json"`, run `python3 "$skill_dir/scripts/workspace_scope.py" doctor --workspace-policy "$workspace_policy"`. Run the [pre-activation qualification](setup.md#qualify-before-activation) on the running route. Record observed results in private, mode-0600 evidence against the exact doctor fingerprint. Preview `enable` with `--workspace-policy "$workspace_policy" --evidence "$evidence"`, then repeat with `--apply` after the matching scope has been approved. A missing or mismatched receipt leaves capture inactive.

## Connect a client

Resolve `python_path` and `proxy_path` to the absolute installed executables
(`command -v python3` and `command -v mcp-proxy`). Launch the agent from the exact
repository root. Choose the native MCP registration for your client:

```bash
codex mcp add hindsight-memory -- "$python_path" \
  "$skill_dir/scripts/mcp_launcher.py" "$runtime_env" "$proxy_path" \
  --workspace-policy "$workspace_policy"

pi mcp add hindsight-memory -- "$python_path" \
  "$skill_dir/scripts/mcp_launcher.py" "$runtime_env" "$proxy_path" \
  --workspace-policy "$workspace_policy"
```

For one manually enabled project, use `--policy "$project_policy"` instead. Where
an MCP server of the chosen name already exists, confirm the owner and preserve
the existing entry or use a distinct name. The launcher supplies the credential
to the proxy from the private environment file. Workspace startup creates a
missing empty bank; verify its project binding with a read in a fresh interactive
client, then perform an explicitly approved synthetic synchronous retain and
read it back. The single-project launcher does not create a missing bank. For
that route, use an existing approved bank or perform the approved initial
synthetic retain before expecting successful reads. A missing-bank error alone
does not establish a connection failure.

## Opt in to compact session capture

In Codex, add a command to the native [Stop and SessionEnd hooks](https://developers.openai.com/codex/hooks)
and review both definitions in the client's hook controls. Preserve the existing
hook chain. The command for both events is:

```bash
python3 /absolute/installed/hindsight-memory/scripts/session_hook.py \
  --workspace-policy /absolute/private/workspace.json
```

In pi, load the installed example explicitly. It listens to `agent_settled` and
`session_shutdown` and queues only policy-bound, persisted TUI sessions with a
selected history. Tree navigation resets the prior turn's completion status;
an empty selected root leaves any earlier checkpoint unchanged. Recorded abort
metadata survives reloads and later checkpoints in the private queue and ledger.

```bash
HINDSIGHT_PROJECT_MEMORY_WORKSPACE_POLICY="$workspace_policy" \
  pi -e "$skill_dir/assets/pi-session-checkpoint.js"
```

Set `HINDSIGHT_PROJECT_MEMORY_PYTHON` to select an absolute Python executable
when the client PATH differs. Drive a new eligible session to a settled turn and
verify the checkpoint. Process an approved bounded batch separately:

```bash
python3 "$skill_dir/scripts/weekly.py" --workspace-policy "$workspace_policy" \
  --docker "$(command -v docker)" --compose "$compose_file" \
  --worker "$skill_dir/scripts/worker.py" --mode intake --max-sessions 8
```

Read the resulting memory in the same bank. [Disable capture or recover an
existing installation](setup.md#acceptance-and-recovery) through the existing
policy and service owner. Set `HINDSIGHT_MEMORY_DISABLED=1` before launching a
client for a session-level opt-out.
