---
name: hindsight-project-memory
description: Find or preserve project decisions, corrections, handoffs and other durable context in an approved Hindsight bank, or set up, diagnose or enable local project or workspace memory. Use when asked about prior project work, source-backed reflection or compact Codex/pi session outcomes.
license: Apache-2.0
compatibility: Manual use requires an approved Hindsight MCP bank. Local setup uses Linux/WSL, Python 3.11+, Docker Compose and Ollama. Native session checkpoints use Codex CLI or pi.
metadata:
  author: stark-ai-de
  category: engineering-workflows
  version: "0.4.0"
---

# Hindsight Project Memory

## Goal

- Use Hindsight for approved project memory.
- Reuse an accepted workspace scope for normal in-scope repositories; do not repeat enrollment interviews.
- Greppy is an optional workspace orchestrator that can display Hindsight readiness. This skill owns memory setup, enablement and capture; see [tool roles and workspace boundaries](references/setup.md#tool-roles-and-workspaces).

## When to use

- Use for explicitly requested local setup, diagnosis and enablement, or to recover project context and handle approved durable writes through an existing Hindsight MCP connection.

## When not to use

- Do not use for global memory cleanup, arbitrary transcript uploads, document synchronization owned by Karakeep, or implicit memory enablement during search setup.

## Workflow selection

| Workflow | Outcome                                                                                  |
| -------- | ---------------------------------------------------------------------------------------- |
| `setup`  | Inspect/adopt the owner and prepare a pinned local service and client connection         |
| `doctor` | Read configuration, running image/route and qualification without repairs or model calls |
| `enable` | Enable an approved project or workspace after qualification, or disable future intake    |
| `use`    | Perform explicitly authorized retention, recall or reflection in the selected bank       |

- For clear authorized intent, announce the route and proceed.
- For a bare invocation or options request, show all four.
- Options alone authorize no action.

## Inputs to inspect

- Inspect host/platform, existing service and package owners, endpoint, exact project and session roots, model route, current account/credentials and client tools.
- For a clean Linux or WSL installation, use the [Linux quickstart](references/linux-quickstart.md). For an existing installation, policy changes or recovery, use the [setup and qualification guide](references/setup.md). For an already connected bank, use the [manual workflow](references/use.md).
- When upgrading the incubator `hindsight-memory` skill, follow the [upgrade route](references/setup.md#upgrade-from-the-incubator-skill) and preserve its service, storage and bank identities.
- Never create a second service/account to work around a connection failure.
- Private configuration, transcripts and runtime state stay outside source repositories and the Nix store.

## Workflow

### setup

1. Reuse a deployed Hindsight instance when its owner, immutable image and privacy
   contract match. Otherwise prepare the pinned Compose template through the host
   owner. Review storage, ports, credentials and model processing before activation.
2. Reuse existing private model settings. Only when creating new settings, run
   `scripts/initialize.py` with an explicit namespace and provider. New setups default to BGE-M3 embeddings;
   preserve an existing qualified embedding model. HTTPS is required for an
   external gateway unless its exact HTTP route was explicitly accepted.
3. Resolve `assets/workspace.example.json` for accepted roots and sparse exclusions,
   or retain an existing `assets/project.example.json` policy. Store it privately
   with mode 0600. Record content/provider scope; search discovery or installation
   alone does not authorize intake.
4. Qualify synthetic retain/readback, project isolation, private raw-text behavior
   and embedding dimensions. Compare declared and actually running model routes.
   Use `enable` only after those checks pass; verify a fresh client connection.

### doctor

- Run `python3 scripts/project_scope.py doctor --policy /absolute/private/project.json`.
- For workspace scope, use `scripts/workspace_scope.py doctor --workspace-policy POLICY`.
- To check one exact repository without registering a bank, use `python3 diagnostics/workspace_status.py --workspace-policy POLICY --repo /absolute/repository`.
- It reads selected private files and Docker metadata; it does not start services, invoke models, retain content, migrate data or create receipts.
- Report its scoped route/enablement result separately from retrieval quality and freshness.
- Use the [diagnostic outcomes](references/use.md#diagnostic-outcomes) to report what is reachable, empty, stale, excluded or restricted from existing evidence. Missing host access leaves service status unverified.
- Legacy unbound pilot markers do not qualify the new project workflow.

### enable

- Review the exact root, bank, content scope and provider/privacy acceptance.
- The project policy must record consent.
- Run `scripts/project_scope.py enable --policy POLICY --evidence EVIDENCE` to preview, then add `--apply` within that authority.
- Evidence must match the current effective route fingerprint and all required synthetic checks.
- The helper does not independently prove human-entered results.
- An unchanged repeat is a no-op.
- A changed route requires reviewed qualification; disable the old marker before enabling new evidence.
- `disable` also previews and requires `--apply`; it leaves stored memories and queued records in place.

- For workspace scope, preview/apply `scripts/workspace_scope.py enable --workspace-policy POLICY --evidence EVIDENCE`.
- Its one activation cutoff covers exact active repositories under accepted roots.
- Keep reference clones excluded; map linked worktrees explicitly. Preserve existing bank IDs through overrides.
- Pass exactly one of `--workspace-policy POLICY` or `--policy POLICY` to the session hook, worker and MCP launcher.
- Preserve an existing hook chain.
- Qualify one actual trigger; prompt instructions alone are not an automatic schedule.
- Use Codex `Stop`/`SessionEnd` and pi `agent_settled`/`session_shutdown` as local checkpoints.
- Keep capture local and cheap. The worker rechecks route qualification before each dispatch.
- Run bounded `weekly.py --mode intake --max-sessions 8` separately from `--mode weekly` reflection.
- Respect `HINDSIGHT_MEMORY_DISABLED=1` and source-specific session roots. Missing explicit policies never select legacy defaults.

### use

1. Confirm the already connected bank belongs to the project and the owner has
   approved the operation and processing route. Use the actual MCP tools in the
   current client. An approved connection works directly without local setup or
   session capture. If the bank belongs to another project or its binding is
   unverified, end use before calling any Hindsight tool and name the evidence needed.
2. Follow the [manual workflow](references/use.md). For a project overview,
   search and open relevant pages, then fall back to recall. Recall a specific
   incident directly. Use reflection for questions requiring evidence from
   several memories. Cite useful evidence and check current repository truth.
3. For an expressly authorized correction or handoff, use synchronous retention
   and read back the returned IDs. Offer the prepared note when the connection
   cannot safely write and verify it.

## Safety rules

- Preserve private file permissions, worker UID/GID, input validation, secret
  rejection and source-backed reflection checks when packaging helpers.
- Never widen credentials, select a paid/external provider or ingest another
  project implicitly. Local storage does not make model processing local.
- Raw-text enforcement uses a pinned upstream internal interface. Requalify it
  when changing Hindsight. Bank boundaries and client access must be tested.
- Diagnose with known read-only routes. Do not use the LLM health endpoint for
  routine diagnosis: it can make a real provider call.
- Legacy helper defaults exist only for a reviewed compatibility migration; new
  setups always use an explicit project or workspace policy and namespace.

- Report setup, qualification, enablement, real trigger and observed usefulness separately.
- A healthy endpoint or old activation marker is not complete readiness.

## References

- Use [setup and qualification](references/setup.md) and the private policy example in `assets/project.example.json`.
- Compose pins Hindsight 1.2.1. Compact intake uses the bundled Python Codex/pi reader; the old parser build assets remain compatibility tools.

## Scripts

- `project_scope.py` previews enable/disable and diagnoses without writes; `--apply` performs the selected enablement change.
- `workspace_scope.py` manages the accepted workspace grant and persistent exact-root bank registry.
- `diagnostics/workspace_status.py` reports repository eligibility and workspace qualification without creating state; bank existence and retrieval freshness remain separate.
- `diagnostics/bank_aliases.py` previews readable names for existing qualified workspace banks. Only use `--apply` for an explicitly requested naming change; see the [workspace guide](references/setup.md#optional-bank-display-names).
- `mcp_launcher.py` checks the qualified workspace's exact bank before connecting;
  it creates a missing empty bank after a 404 without retaining facts. Keep its
  private state separate from other tools and requalify after helper changes.
- `initialize.py` creates private settings without overwriting.
- `build_parser.py` previews, then downloads/builds only with `--apply`.
- The hook/weekly/MCP helpers require an explicitly adopted project or workspace policy for new installations.
- `activate.py` exists only for legacy migration compatibility.

## Output format

- Report selected workflow and project, existing owner, changes or exact next steps, qualification evidence, enablement status and remaining limits.
- Never print secrets.

## Completion criteria

- The selected workflow is verified at its own layer; setup/enablement are not called complete from a health check.
- New automation has a tested trigger and exact scope.
- Check result counts and pending records; an empty checkpoint is not proof that an outcome was retained.

## Failure modes

- Stop affected intake on missing consent, changed binding, private-file violations, unqualified image or incomplete extraction.
- Preserve pending records and data.
- Report blocked host access separately and route repairs through the existing owner.
