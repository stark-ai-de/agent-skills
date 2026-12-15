# Fresh standalone Linux setup

- This route uses the native GrepAI CLI, local Ollama embeddings and GOB storage. When a repository already belongs to shared search, use its existing workspace owner, such as Greppy where adopted.
- This guide covers NixOS/WSL2 and Ubuntu 24.04 x86-64. Verify the pinned versions and project-scoped search on the target environment before indexing private code.

## Install through the host owner

```mermaid
flowchart TB
  Root["Exact Git root"] --> Owner{"Already registered<br/>in a shared workspace?"}
  Owner -->|Yes| Shared["Use its existing owner<br/>and shared setup"]
  Owner -->|No| Local["Native local config<br/>Ollama and GOB"]
  Local --> Check["Qualify fixture search<br/>and a fresh client"]
```

- Linked worktree or ambiguous ownership: resolve the scope before setup; the helper refuses to guess.

- On NixOS, declare the GrepAI flake at revision `dd38459f31a8b25e49b886511a15667caf43478b` through the existing Nix owner.
- Its NAR hash is `sha256-PrTLLs3pX2pCdXeDnDQ6uYTT0SMvDX72stAGfPMT1Ug=`.
- Use Nix-managed Python with PyYAML and the existing Ollama service.
- Do not install another imperative copy over a declarative package.

- On Ubuntu, use Git, GNU coreutils, Python 3.12 with PyYAML, and Ollama through the selected package/service owner.
- For the native GrepAI 1.1.0 x86-64 binary, download [`grepai_1.1.0_linux_amd64.tar.gz`](https://github.com/yoanbernabeu/grepai/releases/download/v1.1.0/grepai_1.1.0_linux_amd64.tar.gz) to a temporary directory.
- Its SHA-256 is `f95efe79687c686563e45fa5c6380195847aa7897c6ee3e1ab328d4b4f24fa30`, verified against upstream release metadata.
- Check before extracting and installing the executable in the adopted bin directory; inspect `grepai version` and `grepai init --help`.
- Never pipe a downloaded installer into a shell or overwrite another owner's executable.
- The Ubuntu workflow uses [Ollama 0.40.3](https://github.com/ollama/ollama/releases/tag/v0.40.3). Verify the release asset digest before installing through the host owner.

## Prepare and qualify one project

1. Inspect exact Git root, existing global workspace registrations, `.grepai`,
   `.grepaiignore`, nested repositories and symlinks. Use shared onboarding if an
   existing owner already registers this root. A linked worktree needs an explicit
   inheritance decision; the helper refuses to guess.
2. For a new configuration, run `python3 scripts/standalone.py --repo ROOT`
   to preview the staged initialization and final destination, then add `--apply`
   within setup authority. The helper uses native
   initialization in a private temporary directory and installs the completed
   `.grepai` directory with GNU `mv --no-clobber`. It puts the ignore marker inside
   `.grepai` and preserves existing project files. A setup collision asks the
   operator to review the resulting owner before retrying. GOB stores the index
   under the private `.grepai` once an authorized watcher starts.
   Ignore-rule review skips only exact directory names excluded by native rule
   discovery, using pinned defaults for preview and the generated configuration
   before publication. Directories ignored only by `.gitignore` still need review.
3. Adopt local Ollama on loopback with `OLLAMA_NO_CLOUD=1`. Pull `bge-m3` only with
   model installation authority. Require `/api/tags` to report manifest digest
   `7907646426070047a77226ac3e684fbbe8410524f7b4a74d02837e43f2146bab` for that model;
   stop on a moved tag and review a new profile. An authorized `/api/embed` with
   `{"model":"bge-m3","input":"synthetic qualification"}` must produce one
   finite nonzero vector of length 1024. This is a model call, never doctor.
4. Add exclusions for nested/foreign roots. Native 1.1.0 can follow file symlinks;
   keep private material outside this root and exclude links before indexing.
   Index a disposable public fixture first. Within the authorized root run
   `grepai watch --no-ui` under its chosen process/service owner. Wait for initial
   scan and watch-loop evidence; record its owned PID/unit.
5. Run `grepai search --json -n 3 "fixture behavior"` from that exact root and
   verify source lines. Change then delete the fixture source and verify both
   propagate. Check ignored sentinels never enter the index. A query is allowed
   here as setup qualification; it can initialize state and is not a read-only
   diagnostic by default. Stop only the fixture's owned watcher when finished.

- Existing installations retain their provider/model/storage.
- Model changes require an explicit migration and recovery plan; do not edit a dimension just to hide an index mismatch.
- Never use the provider named `synthetic` as an offline test stub: it is a hosted provider, not a local fake.

## Codex CLI connection

- Merge the following through the existing client configuration owner, using the actual absolute executable and exact project paths:

```toml
[mcp_servers.grepai_project]
command = "/absolute/bin/grepai"
args = ["mcp-serve", "/absolute/project"]
```

- Use the selected server's project-scoped tools.
- Confirm actual skill discovery and tool calls in a fresh Codex CLI session.
- A declared MCP table is not evidence that the current session loaded it.
- Installation of this skill does not register MCP, index code, or enable any memory system.

## Pi connection

On Linux or WSL, inspect the active `/mcp` owner and existing registrations first.
If an extension owns MCP, use its configuration. For Pi's built-in client, run
only the command for the chosen mode from the approved Git root. Inspect
`~/.pi/agent/mcp.json` and `.pi/mcp.json` first. Adding an existing name can
replace a project entry or shadow a user entry. Keep local paths out of Git.
Check that the index excludes `.pi/` before starting a watcher. Review existing
configurations separately.

For a prepared standalone project, bind the server to the indexed root.

```bash
root=$(git rev-parse --show-toplevel) && [ "$(pwd -P)" = "$root" ] &&
  pi mcp add --local grepai -- grepai mcp-serve "$root"
```

For shared search, match the exact root in the registered project list first.
Set `workspace` to its workspace name and record its assigned project ID.

```bash
pi mcp add --local grepai -- grepai mcp-serve --workspace "${workspace:?Set the registered workspace name}"
```

In a fresh trusted session, confirm the skill and server are loaded. For an
authorized standalone qualification, run `grepai_search` for a known behavior.
For shared setup or diagnosis, first verify that the exact search route leaves
the store, locks, usage statistics and watcher state unchanged. Otherwise mark
search as pending. For shared queries pass both `workspace` and `projects`
(the matched project ID). Check a returned range against the local file.
A missing project, a stale match and an unavailable server need different
remedies. Never substitute a sibling checkout or broaden the query to make the check pass.

## Evidence and recovery

- Record exact tool/model versions and roots, install result, retrieval, changes, deletions, exclusions, repeated setup and the client route separately.
- The bundled isolated lifecycle evaluation uses a loopback embedding stub; it proves index plumbing and source propagation, not real model quality or fresh-machine support.
- Keep real provider and Ubuntu installation evidence distinct.
- Preserve the old configuration/index until a migration is verified; stop the owned watcher before rollback and never delete another workspace's collection.

- Sources: [upstream initialization](https://github.com/yoanbernabeu/grepai/blob/dd38459f31a8b25e49b886511a15667caf43478b/cli/init.go), [MCP guidance](https://github.com/yoanbernabeu/grepai/blob/main/docs/src/content/docs/mcp.md).
- Native ignore scope: [pinned defaults](https://github.com/yoanbernabeu/grepai/blob/dd38459f31a8b25e49b886511a15667caf43478b/config/config.go), [rule discovery](https://github.com/yoanbernabeu/grepai/blob/dd38459f31a8b25e49b886511a15667caf43478b/indexer/gitignore.go).
- Installed 1.1.0 help confirms `--model`, `--backend gob` and the root argument to `mcp-serve`; newer main-branch documentation is not version qualification.
