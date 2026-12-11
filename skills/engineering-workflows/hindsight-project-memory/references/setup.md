# Setup and qualification

For a new installation, start with the [Linux quickstart](linux-quickstart.md).

## Contents

- [Tool roles and workspaces](#tool-roles-and-workspaces)
- [Upgrade from the incubator skill](#upgrade-from-the-incubator-skill)
- [Workspace scope](#workspace-scope)
- [Repository status](#repository-status)
- [Optional bank display names](#optional-bank-display-names)
- [Existing single-project scope](#project-enablement)
- [Agent access and session automation](#agent-access-and-optional-session-automation)
- [Restrict MCP tools](#restrict-mcp-tools)
- [Compact content and bounded intake](#compact-content-and-bounded-intake)
- [Qualification before activation](#qualify-before-activation)
- [Acceptance and recovery](#acceptance-and-recovery)

- Use the host's existing package/service owner.
- On NixOS, package immutable helper artifacts and render service configuration declaratively.
- On standard Linux, use Python 3.11+, Docker Engine with Compose, and the pinned upstream image in `assets/compose.yaml`.
- Hindsight setup works independently of the optional Greppy workspace orchestrator.
- Native Windows is outside the initial profile; use the Linux/WSL environment.

## Tool roles and workspaces

GrepAI provides semantic code search. Greppy optionally coordinates repository
discovery, shared search and readiness. Hindsight stores and retrieves approved
project context; this skill owns its enablement, session capture and reflection.
Codex CLI and pi are the session sources, not Greppy.

| Configuration                  | Controls                                                             | Owning tool or skill              |
| ------------------------------ | -------------------------------------------------------------------- | --------------------------------- |
| GrepAI workspace               | Search membership and indexes                                        | `grepai` and `grepai-repo-setup`  |
| Greppy workspace configuration | Adopted discovery, orchestration and optional reuse assessment       | `greppy` and `greppy-workspace`   |
| Hindsight workspace policy     | Memory consent, repository-to-bank mappings and source session roots | This skill's `workspace_scope.py` |

Files named `workspace.json` are not interchangeable. Keep their configuration
and state separate, even when the tools cover the same repositories. Search
registration and a Greppy readiness report do not enable Hindsight capture; use
this skill's qualified `enable` workflow for the accepted memory scope.

## Prepare without changing an existing installation

- Inspect ports 18888/19999, existing Compose projects, volumes and model services.
- Do not recreate or rename existing volumes.
- The template binds APIs to loopback and uses its own persistent storage.
- It disables raw document storage, content debug dumps and traces and mounts the private-storage validator read-only.

- Resolve `@COMPOSE_PROJECT@`, `@RUNTIME_ENV@`, `@POLICY@` and `@CODEX@` with reviewed absolute paths.
- `@CODEX@` is needed only for the optional existing Codex login provider.
- The provider remains a separate explicit choice; no personal gateway exception is included.
- Validate the rendered Compose file before starting it.

- Create settings in the selected private namespace.
- For example, when a local generative model has already been approved and installed:

```sh
python3 scripts/initialize.py --namespace hindsight-project-memory \
  --provider ollama --model APPROVED_GENERATIVE_MODEL --embedding-model bge-m3
```

- For an HTTPS gateway, choose `openai-responses`, its exact `--base-url`, model and owned mode-0600 `--key-file`.
- `--accepted-http-base-url` is only for a separately accepted exact route; it is not a recommended setup default.
- Initialization does not overwrite an existing configuration.
- Validate actual embedding output and dimensions before creating any bank/index.
- Do not change an existing collection's embedding model in place.

- The initializer and template are preparation tools.
- Starting the Compose service, creating accounts/banks and calling models require the corresponding setup scope.
- No model invocation is part of doctor.

## Upgrade from the incubator skill

The public `hindsight-project-memory` name replaces the incubator `hindsight-memory`
skill. Its fresh-install namespace and Compose project name are defaults for new
services; they are not a storage migration.

1. Inspect the installed helper paths, existing MCP entry, hooks and service owner.
   Preserve the private runtime environment, namespace, Compose project name,
   named volumes, policy, bank IDs and state directory. Do not rerun the fresh
   initializer or create a second Compose project to match the public name.
2. Before switching helpers, disable the existing project or workspace grant with
   its current helper and policy, then disconnect its MCP clients. Follow
   [requalification after a change](#requalify-after-a-change). Keep memories and
   pending records in place.
3. Install the public skill and update only the owned helper references in hooks,
   MCP registration and `privatePolicyFile`, including its Compose bind source
   when it points into the retired skill directory. Keep the existing MCP server
   name; registration under the public name is optional, not an additional server.
   Restart the existing service through its owner if its bind mount changed.
4. Run doctor with the new helpers and the preserved policy. Helper bytes are part
   of the route fingerprint: even the initializer's renamed CLI default requires
   fresh qualification. Repeat the synthetic checks, preview and apply enablement
   with matching private evidence, then reconnect and read the existing bank.

Reactivation starts a new capture cutoff. Previously started sessions and pending
records are not automatically backfilled; preserve and review them separately.
Never copy an old receipt or timestamp to suppress requalification. Legacy
`hindsight-greppy` paths and explicit `--namespace hindsight-memory` remain valid
for their existing owners and do not need a blanket rename.

The legacy pilot uses the `~/dev/greppy` project root, `hindsight-greppy`
configuration/state directories and the `greppy` bank. These are compatibility
identifiers, not a Greppy installation requirement or a separate session format.
The public initializer CLI defaults to `hindsight-project-memory`; its Python
function retains the legacy namespace for existing callers. `activate.py` is
only for that legacy pilot. New installations use the project/workspace policy
and enablement commands below.

The Compose template also retains `HINDSIGHT_API_WORKER_ID: hindsight-greppy`
for fresh installations. This names a Hindsight worker and does not invoke
Greppy. The memory policy selects the bank separately. Preserve deployed worker
and storage identifiers when updating the skill.

## Workspace scope

Use one mode-0600 policy based on `assets/workspace.example.json` when the accepted
scope covers development roots or a group of repositories. The template is off
and contains placeholders. Installing it does not grant consent or activate intake.
Set `enabled: true` only after recording the accepted roots, exclusions, source
session roots, content scope and model route. `compact-session-outcomes` is the
workspace content mode. Search discovery alone is not enrollment authority.

- `roots` admits actively used exact Git roots; `exclude` removes paths/subtrees.
  Exclude reference clones and separately governed client repositories as needed.
- `sessionsRoots.codex` and `sessionsRoots.pi` limit each source independently.
  Codex automation accepts main interactive CLI sessions; headless/subagent clients
  must not emit eligible capture events. Pi ephemeral sessions skip capture.
- `repositories` contains sparse exact-root overrides, for example
  `"/absolute/dev/project": {"bankId": "existing-bank", "enabled": true}`.
  `enabled: false` pauses that repository inside the accepted maximum scope.
  This switch can be changed without requalifying unrelated repositories. Preserve
  a known existing bank through this override before enrolling it into the new scope.
- `worktrees` maps an exact linked-worktree root to its canonical repository root.
  Both must have the same Git common directory. An unmapped `.git`-file checkout is
  excluded, and a nested repository never inherits its parent's bank.
- First eligible use registers the exact repository in private
  `stateRoot/repositories.json`. The stored `repoId` and `bankId` are reused.
  Independent clones receive separate IDs. An origin URL does not prove identity.
- Reassociation after a move/reclone is explicit: use the saved `repoId` in the
  new root's override and review the change before requalification. Inode-preserving
  moves and replacement at a known root stop rather than silently creating a bank.
  Cross-filesystem moves cannot be identified reliably from Git paths alone; supply
  the override before using the new path. Do not repurpose an old bank for an
  unrelated clone.
  Weekly reflection resolves the current registered root and bank from the saved
  repository ID. Historical import paths stay unchanged, and superseded banks
  are not processed after an approved bank mapping change.

Keep `stateRoot` outside all source roots and dedicated to Hindsight, for example
the absolute path to `~/.local/state/hindsight-workspace`. Do not reuse Greppy's
`~/.local/state/greppy` or another tool's registry directory: their
`repositories.json` formats have different owners. A foreign or malformed registry
is rejected and preserved. Resolve an existing collision through the host owner;
the launcher does not move, merge or overwrite that state.

Reuse the existing runtime environment, immutable image, embedding model/digest
and privacy extension. Do not change an embedding model in an existing bank as
part of this migration.

```sh
python3 scripts/workspace_scope.py doctor --workspace-policy POLICY
python3 scripts/workspace_scope.py enable --workspace-policy POLICY --evidence EVIDENCE
python3 scripts/workspace_scope.py enable --workspace-policy POLICY --evidence EVIDENCE --apply
```

Doctor returns `bindingSha256` for the actual route, even before activation. Use the
same four synthetic checks and reviewed/privacy-accepted route evidence described
below. Record real results; an example is not qualification. Enable creates one
activation timestamp. The hook and worker conservatively skip sessions that began
before it, including resumed old sessions, so enrollment never backfills history.
New repositories inside an unchanged accepted scope need no separate interview.
Changing accepted roots, static exclusions, bank/repository/worktree mappings,
destinations or the remaining policy binding requires reviewed requalification.
Repository `enabled` flags and entries containing only that flag are omitted from
the route binding; they cannot widen the accepted roots or static exclusions.
Adding entries to the private runtime registry does not change the policy binding.

Use `workspace_scope.py disable --workspace-policy POLICY --apply` to remove the
activation marker, or set the workspace/repository off switch to stop new work.
Keep pending references and stored memories. Re-enabling with a new activation
cutoff does not make old pending sessions eligible. Review those separately; do not
discard them automatically.

### Repository status

Check the owner's policy for one exact Git root without enrolling it, creating
state or opening a bank:

```sh
python3 diagnostics/workspace_status.py --workspace-policy POLICY --repo /absolute/repository
```

The helper reports `eligible` or `excluded`, with qualification `ready`,
`unverified` or `disabled`. Invalid inputs or an unverifiable effective route
produce `attention` and exit 1. `ready` means the recorded workspace qualification
matches the effective route for this eligible root; it does not prove that its
bank exists, that memories were retained or that retrieval is current. The command
does not call models. It honors accepted roots, exclusions, repository opt-outs
and explicit worktree mappings; a subdirectory is not an exact repository root.

### Optional bank display names

When readable bank names are explicitly requested, preview the existing registry:

```sh
python3 diagnostics/bank_aliases.py --workspace-policy POLICY
python3 diagnostics/bank_aliases.py --workspace-policy POLICY --apply
```

Preview performs reads only. `--apply` adds a primary alias derived from the
repository basename, or promotes that alias when it already belongs to the bank.
A name owned elsewhere uses a deterministic bank-hash suffix. Existing primary
names and readable canonical IDs are preserved. Output contains result counts
such as `planned`, `named`, `already_named`, `bank_missing` and `collision`.

Only registered, eligible repositories with matching current Git identities and
policy mappings are selected. Stale overrides or malformed/ambiguous registries
must be resolved through the existing owner; the helper does not repair them.
It rechecks private policy, activation, runtime and registry snapshots, repository
identity and effective route qualification before each write. Workspace or
repository opt-outs and `HINDSIGHT_MEMORY_DISABLED=1` prevent naming changes.
Missing banks remain missing. The command does not create banks, change canonical
IDs or registry mappings, move memories, retain content or call models.

The helper uses the pinned [Hindsight 1.2.1 alias API](https://github.com/vectorize-io/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/api/http.py):
GET/POST on `/v1/default/banks/{bank_id}/aliases`, and PATCH with
`{"primary": true}` on `/v1/default/banks/{bank_id}/aliases/{alias}` for promotion.
Successful writes require a readback for the exact canonical bank and primary
alias. A failed or interrupted run may have completed earlier naming changes;
inspect current names before retrying. No rollback deletes an alias.

Updating bundled helpers changes the qualification fingerprint. Have the host
owner follow [requalification after a change](#requalify-after-a-change) before
applying names; do not invent replacement evidence.

## Project enablement

```mermaid
flowchart TB
  Scope["Exact project, content,<br/>bank and provider"] --> Checks["Synthetic qualification<br/>for the running route"]
  Checks --> Enable["Explicit project enablement"]
  Enable --> Manual["Requested memory use"]
  Enable --> Session["Session intake<br/>Only with session-content consent"]
```

- Copy `assets/project.example.json` outside the repository, replace its placeholders and apply mode 0600. Each project gets an explicit bank and independent state root.
- Record actual consent; leaving the placeholder prevents enablement.
- `contentScope: manual-memory` permits only explicitly requested MCP use.
- Keep `sessionsRoot` as an absolute reserved path in the project policy. For
  `manual-memory` it may be absent on disk and is neither created nor read.
  `codex-session-content` requires an existing session directory before enablement.
- Keep `codex-session-content` for an existing approved single-project grant.
  Intake now uses the compact reader for this compatibility mode too; it does not
  upload raw tool inputs/outputs.
- The hook and weekly job reject a manual-memory grant; free-text scope descriptions are not executable filters.
- Sessions can contain other projects' text, so review what is admitted.

- `scripts/project_scope.py doctor --policy POLICY` reports a fingerprint of the declared project policy, private environment, actual running container settings and the mounted privacy extension and helper payload.
- It reads Ollama model metadata, never an embedding or generation endpoint.
- Secret values are never printed.
- It refuses a different image, route, API port or writable/mismatched privacy mount.
- A container restart with identical effective settings does not by itself invalidate evidence.

- After running the real synthetic checks, write a private mode-0600 evidence file:

```json
{
  "schemaVersion": 1,
  "bindingSha256": "FINGERPRINT_FROM_THE_QUALIFIED_RUNNING_ROUTE",
  "modelRouteReviewed": true,
  "modelRoutePrivacyAccepted": false,
  "checks": {
    "retainReadback": true,
    "projectIsolation": true,
    "rawTextDisabled": true,
    "embeddingDimensions": true
  }
}
```

- This is an example, not a receipt.
- Do not copy its passes before measuring them.
- Privacy acceptance may replace route review only when that risk was explicitly accepted.
- Enablement records the evidence digest and current binding; later changes to either policy or the effective route stop new automated intake.

```sh
python3 scripts/project_scope.py enable --policy POLICY --evidence EVIDENCE
python3 scripts/project_scope.py enable --policy POLICY --evidence EVIDENCE --apply
python3 scripts/project_scope.py doctor --policy POLICY
```

## Agent access and optional session automation

- Use a bank-bound MCP endpoint through the existing proxy/client owner.
- The launcher reads the private key into the proxy environment rather than putting it in arguments:

```sh
python3 scripts/mcp_launcher.py RUNTIME_ENV MCP_PROXY --policy POLICY
```

- Compact session automation uses `session_parser.py`; no Node parser or extra
  model summarizer is needed. The pinned upstream parser assets and `--parser`
  argument remain available for installation compatibility.
- Mount the complete installed helper directory read-only for a worker; it imports
  the bundled reader. `weekly.py` supplies this mount and preserves the host UID/GID.

- Pass the explicit policy to `session_hook.py --policy POLICY` and `weekly.py --policy POLICY --docker DOCKER --compose COMPOSE --worker WORKER --parser PARSER`.
- Only new interactive CLI sessions rooted in that project are eligible.
- The worker retains the host UID/GID and mounts only the selected transcript read-only.
- Verify an actual trigger before describing the workflow as unattended.

For workspace scope replace `--policy` with `--workspace-policy` in each command.
The MCP launcher reads the workspace's `runtimeEnv`; its positional runtime argument
is used only by the legacy/project interface. The launcher's working directory must
be the current repository. A connection is bound to that bank at startup. Reconnect
after switching repositories, narrowing a grant, changing the route or disabling
memory; an already-running MCP proxy cannot revalidate each call. A session capture
off switch does not revoke an existing MCP connection.

An eligible workspace launch checks that its mapped API bank exists before
starting the proxy. Hindsight 1.2.1 intentionally returns an error for reads of a
missing bank; local repository registration alone does not create it. After a
config read returns 404, the qualified launcher creates that exact bank with
`PUT /v1/default/banks/{bank_id}` and `{}`, then verifies its config. Existing banks
receive no update. This creates no facts and changes no model or bank settings.
An existing empty bank can return a successful empty memory list or recall.

The bank HTTP checks share a five-second budget and reject redirects, malformed
responses, unexpected bank IDs and errors other than the initial 404. Local policy,
activation, runtime and mapping changes stop creation or startup. A failed request
does not delete a bank or start a second service; a later launch checks again. No
bank initialization runs in the hook, doctor, repository discovery, or legacy and
single-project launcher interfaces. Real retention already creates its bank.

Installing changed Python helpers changes the qualification fingerprint. Run the
[requalification sequence](#requalify-after-a-change) for that payload before using
it; never copy a prior success receipt or rewrite its activation marker. Verify an
actual bank read in a fresh native client, not only initialization and tools/list.

Use the client's native MCP configuration. The [Linux quickstart](linux-quickstart.md#connect-a-client) shows the stdio launcher for Codex CLI and pi. Preserve unrelated tools,
hooks and model settings. Codex hook trust remains a separate native requirement.

Hook payloads use `hook_event_name: Stop` for a provisional completed-turn checkpoint
and `SessionEnd` for final shutdown, plus `source: codex|pi`, `session_id`, `cwd` and
`transcript_path`. Pi also supplies `leaf_id` and, when known,
`completion_status: complete|aborted`. Use pi `agent_settled`, not `agent_end`, for
the completion checkpoint; the latter may still be followed by automatic work.
Codex Stop always receives `{}` on stdout and never requests continuation.
`HINDSIGHT_MEMORY_DISABLED=1`, `memory_disabled: true`, or `is_subagent: true`
suppresses capture. Skip pi noninteractive child clients in the host adapter.
Missing, disabled or invalid explicit policies never fall back to the pilot path.

The hook reads only local consent, activation time, transcript header, exact Git
identity and previous private checkpoint metadata. Registry/queue locks are nonblocking. It neither invokes Docker nor reads
model metadata. The worker checks the full effective route immediately before each
outbound dispatch, including after a policy change during a running batch.

- Ordinary project subdirectories are eligible; nested Git repositories, submodules and linked worktrees need their own project policy.
- The hook, queued-record validation and policy-bound MCP launcher use the same repository-boundary check.
- Before each worker dispatch, the batch rereads its private policy and checks the activation timestamp.
- Disabling/narrowing consent, changing the destination or re-enabling a grant stops that batch and preserves pending records.
- A request already dispatched may finish.
- MCP scope is checked when its transport starts; close and reconnect a running client after changing its grant.

| Root or consent change                                          | Effect                                                                      |
| --------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Ordinary subdirectory                                           | Covered by the applicable parent project grant                              |
| Nested repository, submodule or linked worktree                 | Requires its own project policy                                             |
| Separately granted child repository                             | Eligible under its own grant                                                |
| Disabled/narrowed consent, changed destination or renewed grant | Current batch stops before its next worker dispatch; pending records remain |
| Already-dispatched operation                                    | May finish                                                                  |
| Running MCP transport                                           | Reconnect after changing its grant                                          |

## Restrict MCP tools

The owner can opt into a service-wide allowlist using
`HINDSIGHT_API_MCP_ENABLED_TOOLS`. A read profile for Hindsight 1.2.1 looks like this:

```dotenv
HINDSIGHT_API_MCP_ENABLED_TOOLS=list_memories,search_pages,get_page,recall,get_memory
```

This profile allows retrieval and exact memory inspection. Add `reflect` only
when the model-processing route is approved. For a profile that also accepts
deliberate writes with readback, add `sync_retain`. Keep other tools outside the
allowlist unless their operations are needed and explicitly assigned. Verify
tool discovery and invocation against the running service. In a disposable bank
verify that a denied write and admin call fail and the fixture remains intact.

The operator owns changes to the service's private environment. Before changing
an existing configuration, check all clients that use the instance. For a managed
project or workspace, follow [requalification after a change](#requalify-after-a-change):
disable the existing grant before changing the binding, restart only the owned
service when needed, then qualify and enable the new route. This is separate from the
[manual workflow](use.md) and its operation-level approval.

A bank-bound MCP route limits which bank its tools address. Server-wide tool
filtering limits which operations the service exposes over MCP. Team deployments
also need appropriately scoped credentials and server-side authorization for
the routes their users can reach. The allowlist does not restrict direct HTTP
API calls or make a shared tenant key a per-bank credential.

Sources: [Hindsight 1.2.1 settings](https://github.com/hindsightai/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/config.py)
and [MCP route](https://github.com/hindsightai/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/api/mcp.py).

## Compact content and bounded intake

The Python reader supports Codex CLI JSONL and pi session version 3. It
retains the relevant user request and completed final assistant outcomes, with
source/session identity, timestamp and pi entry IDs. System/developer messages,
reasoning, commentary, tool inputs/outputs, injected recall blocks and compaction
summaries are excluded. Pi traversal follows the supplied leaf and applies native
context edits/retractions. Recorded Pi abort leaves persist in the existing private
queue and intake ledger. The reader excludes assistant entries between each abort
leaf and its nearest preceding user message, including through appended metadata.
Reloading, selecting an ancestor or completing another turn cannot erase that
evidence; completed sibling branches and newer outcomes remain eligible. Missing
abort ancestry keeps the record pending. This does not retract memories already
retained or recover abort evidence discarded by older helpers. Fork entries older than the new session header are
excluded; fork provenance is retained and is not counted as independent recurrence
evidence. Corrections do not automatically delete memories imported earlier.

These are agent-reported observations, not independently verified facts. Final
answers carry useful decisions, fixes, failure reports and source references without
an additional summarization model. A final longer than 6,000 characters becomes a
clearly marked excerpt at a text boundary, with an original-text hash. Consult the
original session for omitted details. Each dispatch admits at most 16 unseen
outcomes and 24,000 serialized content characters from a transcript of at most
32 MiB. Raw secret-pattern rejection, private raw-text enforcement, synchronous
retain and nonempty document readback remain required.

Outcome IDs include source, session and content identity. Known IDs are removed
before budgeting, and oldest unseen outcomes are processed first. Partial batches
remain queued for the next run. A queue file is a dirty reference: the worker reads
the latest complete JSONL prefix, bounded by the hook's `checkpoint_at` timestamp.
Only entries timestamped at or before that checkpoint are eligible; undated scoped
outcomes and future context edits are excluded. This admits delayed flushes whose
native event timestamps predate the hook, without admitting subsequent turns after
capture is paused. A pause preserves earlier queued work and stored memories. A
later enabled checkpoint can admit newer outcomes in the same eligible session,
including turns completed during the pause; it is a capture switch, not deletion
or a permanent exclusion interval.

An incomplete last line, a later append or a newer queue update keeps the record
pending. Pi's explicit leaf still selects the branch. The ledger records checkpoint,
leaf, completion status and recorded abort leaves alongside the transcript digest so a later checkpoint
can admit eligible outcomes even if its transcript bytes are unchanged. These rules
reduce shutdown-flush races; forced termination without any checkpoint is not
guaranteed capture and needs actual client lifecycle qualification.

```sh
python3 scripts/weekly.py --workspace-policy POLICY --mode intake \
  --max-sessions 8 --max-seconds 240 \
  --docker DOCKER --compose COMPOSE --worker WORKER

python3 scripts/weekly.py --workspace-policy POLICY --mode weekly \
  --max-sessions 8 --max-seconds 1800 \
  --docker DOCKER --compose COMPOSE --worker WORKER
```

Run intake through the existing host scheduler, for example every five minutes
while the host runs. It never calls reflection. Keep weekly reflection separate.
Each batch is bounded by session count and elapsed time; one session may need
multiple runs. Status reports retained outcomes, empty/no-new-outcome checkpoints,
unchanged sessions and pending failures separately. An empty checkpoint makes no
model call and is not proof of successful extraction. Zero-fact extraction remains
a failure and preserves its queue record. Pending/revoked records block weekly
reflection rather than produce a falsely complete report.

A timed-out Docker worker is removed using its exact unique generated container
name. If that cleanup cannot be confirmed, the private
`worker-cleanup-required.json` marker stops future batches. Inspect/stop only that
named task-owned container through the existing host owner, then remove the marker
after verification. An already-dispatched API/provider operation may still finish.
Never retry by starting a second stack. Metadata named `commit_at_intake` and
`branch_at_intake` describes the later intake observation, not the revision at which
the source outcome happened; actual outcome revisions belong in its source text.

## Qualify before activation

Run this example against a disposable, loopback Hindsight instance on the
accepted local BGE-M3 route. It creates two synthetic banks and checks synchronous
retention, cross-bank reads, raw-text storage and the embedding dimension. It
reads the key from the private environment file and sends requests to the local
API. Use fresh synthetic banks and keep the result with your private evidence.

```bash
python3 -B - "$skill_dir" "$runtime_env" http://127.0.0.1:18888 <<'PY'
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.request
from urllib.parse import urlsplit
from uuid import uuid4

skill_dir, runtime = map(Path, sys.argv[1:3])
endpoint = sys.argv[3]
sys.path.insert(0, str(skill_dir / "scripts"))
from project_scope import environment
from worker import request

settings = environment(runtime)
os.environ["HINDSIGHT_API_TENANT_API_KEY"] = settings["HINDSIGHT_API_TENANT_API_KEY"]
base = endpoint.rstrip("/") + "/v1/default/banks/"
tests = {}
banks = [f"qualification-{uuid4().hex}" for _ in range(2)]
document = f"synthetic-{uuid4().hex}"
for idx, bank in enumerate(banks):
    os.environ["HINDSIGHT_MEMORY_BANK_API"] = base + bank
    result = request("/memories", {
        "items": [{
            "content": "The release fixture contains a blue maple sample." if idx == 0 else "The second test fixture contains a red cedar sample.",
            "document_id": document if idx == 0 else "isolated-" + document,
        }],
        "async": False,
    })
    assert result.get("success") is True and result.get("async") is False
    print(f"synthetic retain succeeded in bank {idx+1}", flush=True)

try:
    request("/documents/" + document)
except urllib.error.HTTPError as error:
    assert error.code == 404
else:
    raise AssertionError("isolated bank unexpectedly returned first document")
tests["projectIsolation"] = True

os.environ["HINDSIGHT_MEMORY_BANK_API"] = base + banks[0]
stored = request("/documents/" + document)
assert stored["memory_unit_count"] > 0
assert stored["original_text"] is None
tests["retainReadback"] = True
tests["rawTextDisabled"] = True

ollama = settings["HINDSIGHT_API_EMBEDDINGS_OPENAI_BASE_URL"]
if urlsplit(ollama).hostname not in {"127.0.0.1", "localhost", "::1"}:
    raise ValueError("This example qualifies only a loopback Ollama route")
body = json.dumps({"model": "bge-m3", "input": "synthetic release fixture"}).encode()
with urllib.request.urlopen(urllib.request.Request(ollama + "/embeddings", data=body, headers={"Content-Type": "application/json"}), timeout=120) as res:
    assert len(json.load(res)["data"][0]["embedding"]) == 1024
tests["embeddingDimensions"] = True
print(json.dumps(tests))
PY
```

Record the result with the matching `bindingSha256` from doctor and the
reviewed route fields shown in [project enablement](#project-enablement).
After enabling the policy, verify discovery and a real bank read through a fresh
native client.

## Acceptance and recovery

- Qualify each selected provider/image on a disposable bank with synthetic data: successful synchronous extraction with nonempty IDs and readback, exact project scope, private raw-text storage, embedding dimensions, secret rejection, restart, repeat setup and a fresh client session.
- A result payload containing `status: error` is a failure even if the MCP error flag is absent.
- Report source and runtime proof separately.
- Do not claim a fresh installation from unit mocks.

- Use `disable --policy POLICY --apply` to stop future intake without deleting memories or pending queue entries.
- Preserve original package/service references and database volumes for rollback.
- Do not downgrade a migrated database implicitly.
- Review raw transcripts before admitting them: pattern-based secret rejection is useful but cannot guarantee detection of every credential format.

### Requalify after a change

An existing activation cannot be replaced by `enable` when its fingerprint no
longer matches. Remove it through `disable`, preserving memories, pending queue
entries and database volumes. Merely setting `enabled: false` leaves the old
activation marker in place.

1. Disable the affected grant and disconnect its MCP clients. Run only the command
   for the applicable scope:

   ```sh
   # Workspace scope:
   python3 "$skill_dir/scripts/workspace_scope.py" disable --workspace-policy "$workspace_policy" --apply
   # Single-project scope:
   python3 "$skill_dir/scripts/project_scope.py" disable --policy "$project_policy" --apply
   ```

2. Apply the authorized helper, policy or runtime change. Restart only the owned
   service through its existing manager when the change requires it.
3. Keep the accepted policy enabled and run the matching `doctor` command to
   obtain the changed route's fingerprint:

   ```sh
   # Workspace scope:
   python3 "$skill_dir/scripts/workspace_scope.py" doctor --workspace-policy "$workspace_policy"
   # Single-project scope:
   python3 "$skill_dir/scripts/project_scope.py" doctor --policy "$project_policy"
   ```

4. Repeat the [synthetic qualification](#qualify-before-activation), record actual
   results against that fingerprint in private mode-0600 evidence, and preview
   enablement for the matching scope:

   ```sh
   # Workspace scope:
   python3 "$skill_dir/scripts/workspace_scope.py" enable --workspace-policy "$workspace_policy" --evidence "$evidence"
   # Single-project scope:
   python3 "$skill_dir/scripts/project_scope.py" enable --policy "$project_policy" --evidence "$evidence"
   ```

   After reviewing the matching result, repeat only that command with `--apply`.
   Reconnect the affected clients and verify an actual bank read.

Reactivation creates a new cutoff. Sessions begun before it, including pending
sessions, remain ineligible for automatic intake; preserve and review them
separately. Do not copy the old timestamp or manufacture a matching receipt.

- Sources: [upstream Hindsight](https://github.com/vectorize-io/hindsight), its pinned 1.2.1 coding-agent parser and configuration interfaces;
  [bank HTTP contract](https://github.com/vectorize-io/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/api/http.py)
  and [missing/empty bank read tests](https://github.com/vectorize-io/hindsight/blob/v1.2.1/hindsight-api-slim/tests/test_bank_scoped_read_404.py).
- Upstream main documentation does not establish compatibility for another image version.

## Embedding and generative model identity

- New project grants currently qualify Ollama-backed embeddings only.
- Set `embeddingDigest` to the approved model manifest; the example pins BGE-M3. With a local generative provider also set `generativeDigest` and use the same Ollama instance.
- Both policy templates include the local `generativeDigest` placeholder. Replace
  it with the approved Ollama model digest; an external generative route does not
  use this field. Do not change an existing qualified model to match an example.
- The helper compares `/api/tags` before every outbound worker invocation, so changing a model behind the same tag stops intake.
- Embedded BGE-M3 remains a legacy fallback and needs separate project-policy qualification before new enablement.
