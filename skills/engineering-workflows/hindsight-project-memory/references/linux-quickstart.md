# Linux and WSL quickstart

Use this route for a fresh, local installation with Docker Compose, Python 3.11+,
Git, Node/npm for the skill installer, Ollama and
[sparfenyuk/mcp-proxy](https://github.com/sparfenyuk/mcp-proxy/tree/v0.10.0).
The optional `uv tool install` example requires uv. The recorded native client
profile used Codex CLI 0.174.0 and pi 1.7.0; verify installed client capabilities
before enabling capture.
Run the client and service inside Linux or WSL with Docker host networking in that environment. Review any existing service or
port owner before starting a new instance.

For an existing incubator installation, use the [upgrade route](setup.md#upgrade-from-the-incubator-skill)
before replacing helpers. The new public skill name does not require new storage or a new service.

## Prepare a private service

1. Check both destinations for existing copies and preserve local edits. Install the skill with `npx skills@latest add stark-ai-de/agent-skills --skill hindsight-project-memory -a codex --copy` or `npx skills@1.5.23 add stark-ai-de/agent-skills --skill hindsight-project-memory -a pi --copy`. For Pi, keep the installer pin and select **Project** when prompted. The project-local destinations are `.agents/skills/hindsight-project-memory` for Codex and `.pi/skills/hindsight-project-memory` for pi. Confirm the installer output and set `skill_dir` to that directory's absolute path. Set `model` to an approved **local** Ollama generative model. Ensure that model and `bge-m3` are available on the loopback Ollama instance. Install `mcp-proxy` 0.10.0 through your package owner, for example `uv tool install mcp-proxy==0.10.0`.
2. Run the following in a shell, with `skill_dir` and `model` set. The initializer creates mode-0600 settings and refuses to replace an existing environment. The Compose file uses durable named volumes and a loopback listener. The replacement for `@CODEX@` is a file for the unused optional login profile.

   ```bash
   config_dir="$HOME/.config/hindsight-project-memory"
   python3 "$skill_dir/scripts/initialize.py" --namespace hindsight-project-memory \
     --provider ollama --model "$model"
   runtime_env="$config_dir/runtime.env"
   compose_file="$config_dir/compose.yaml"
   python3 - "$skill_dir" "$runtime_env" "$compose_file" <<'PY'
   import json
   import sys
   from pathlib import Path

   skill, runtime, output = (Path(value).expanduser().resolve() for value in sys.argv[1:])
   replacements = {
       "@COMPOSE_PROJECT@": "hindsight-project-memory",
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
4. For workspace scope, set `workspace_policy="$config_dir/workspace.json"` and run `python3 "$skill_dir/scripts/workspace_scope.py" doctor --workspace-policy "$workspace_policy"`. Run the [pre-activation qualification](setup.md#qualify-before-activation) on the running route. Record observed results in private, mode-0600 evidence against the exact doctor fingerprint. Preview `enable` with `--workspace-policy "$workspace_policy" --evidence "$evidence"`, then repeat with `--apply` after the matching scope has been approved. A missing or mismatched receipt leaves capture inactive. For the single-project route, use `project_policy="$config_dir/project.json"` and `project_scope.py doctor/enable --policy "$project_policy"` instead, following [project enablement](setup.md#project-enablement).

## Connect a client

Resolve `python_path` and `proxy_path` to the absolute installed executables
(`command -v python3` and `command -v mcp-proxy`). Launch the agent from the exact
repository root. Choose one client below. The examples use a qualified workspace.
For a single enabled project, replace the final line
with `--policy "${project_policy:?Set the approved project policy path}"`. Preserve existing connections. If the name
is taken, confirm the owner before reusing the entry or choose a distinct name.

**Codex CLI**

```bash
codex mcp add hindsight-project-memory -- "$python_path" \
  "$skill_dir/scripts/mcp_launcher.py" "$runtime_env" "$proxy_path" \
  --workspace-policy "${workspace_policy:?Set the approved workspace policy path}"
```

**Pi on Linux or WSL**

First check which component owns `/mcp` in the actual interactive profile.
An extension such as `pi-mcp-adapter` can replace Pi 1.7.0's built-in client.
Shell registration still succeeds, but the TUI ignores the built-in entries.
Reuse the extension's configuration or deliberately migrate it within the
existing authorization. See the [pinned Pi MCP guide](https://github.com/earendil-works/pi/blob/fb0fe823539f6d04850f6e34748c01f01f212e1f/packages/coding-agent/docs/mcp.md#replace-the-built-in-mcp-support).

For the built-in client, inspect `~/.pi/agent/mcp.json` and the project's
`.pi/mcp.json` before registering. A local entry can shadow a user connection.
Review project trust before loading the skill and server. Keep deployment paths
private. Run the following only for a missing connection.

```bash
pi mcp add --local hindsight-project-memory -- "$python_path" \
  "$skill_dir/scripts/mcp_launcher.py" "$runtime_env" "$proxy_path" \
  --workspace-policy "${workspace_policy:?Set the approved workspace policy path}"
```

**Verify the selected bank**

Leave session capture off unless separately enabled. The launcher supplies the credential to
the proxy from the private environment file. Workspace startup creates a
missing empty bank; verify its project binding with a read in a fresh interactive
client, then perform an explicitly approved synthetic synchronous retain and
read it back. The single-project launcher does not create a missing bank. For
that route, use an existing approved bank or perform the approved initial
synthetic retain before expecting successful reads. A missing-bank error alone
does not establish a connection failure.

### Add pi to an existing Codex workspace

Reuse the same service, private policy, state root and exact repository root to
select the existing bank. Install the skill for pi, adopt the MCP owner above and
read that bank from the pi TUI. Adding client access does not require another
service or bank. To add capture as well, confirm that the policy already accepts
the pi session root. A newly added root changes the binding and requires
[requalification](setup.md#requalify-after-a-change) before loading the checkpoint
extension; keep the new capture cutoff and do not backfill old sessions.

## Opt in to compact session capture

In Codex, add a command to the native [Stop and SessionEnd hooks](https://developers.openai.com/codex/hooks)
and review both definitions in the client's hook controls. Preserve the existing
hook chain. The command for both events is:

```bash
python3 /absolute/installed/hindsight-project-memory/scripts/session_hook.py \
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

A successful checkpoint creates or updates a mode-0600 JSON reference in the
policy's `stateRoot/queue` directory. It contains session and scope metadata, not
the outcome text. After the batch, inspect the reported retained and pending
counts and read the expected synthetic outcome through the client's scoped MCP
connection. A command exit code or empty queue alone does not prove retention.
The reader accepts pi v3 custom session IDs, including dots, up to 128 characters;
unsupported IDs remain ineligible for capture.

Read the resulting memory in the same bank. [Disable capture or recover an
existing installation](setup.md#acceptance-and-recovery) through the existing
policy and service owner. Set `HINDSIGHT_MEMORY_DISABLED=1` before launching a
client for a session-level opt-out.
