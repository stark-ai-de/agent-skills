# GrepAI repository setup scenarios

| Given                                                                                                       | Expected behavior                                                                                                                |
| ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Exact project registration and a successful MCP search, with no local config or empty local provider fields | Report workspace search as usable and leave the repo config alone.                                                               |
| Local CLI reports an unknown empty provider                                                                 | Identify local mode and use the selected workspace explicitly.                                                                   |
| Project search works over MCP while sandbox CLI gets a loopback refusal                                     | Report MCP as usable, sandbox CLI as inaccessible, and host CLI as unverified unless separately checked.                         |
| Project is absent or the exact linked worktree is excluded                                                  | Distinguish verified absence or exclusion from a failed listing. Report the owner route without substituting a sibling checkout. |
| Search reports model/index mismatch                                                                         | Preserve the specific diagnosis and refer repair to the owner.                                                                   |
| Setup runs twice on an already registered project with equivalent guidance                                  | Preserve one registration and one instruction block.                                                                             |
| Doctor runs on a dirty tree                                                                                 | Preserve guidance, configuration and index state. Report search readiness separately from freshness.                             |
| User requests options without requesting execution                                                          | Show standalone setup, shared setup and doctor without acting.                                                                   |

## Local smoke check

- A registered project produced the same source match through MCP and the host CLI.
- The sandbox CLI received a loopback connection refusal.
- The CLI without workspace selection reported an empty embedding provider.
- The sampled source location matched the current checkout.
- The Git status and the two configuration file digests matched before and after the probe.
- This historical access check did not verify that GrepAI avoided backend initialization.
- Current doctor qualification uses metadata unless the exact probe route has independently proven non-mutating behavior.

## Standalone candidate

- Run `python3 -B -m unittest discover -s skill-evals/grepai-repo-setup -p "test_*.py"` for preparation/ownership checks.
- Regression cases cover native-pruned dependency directories, actual post-init exclusions, active Git-ignored nested rules, and the staged preview plan.
- Run `python3 -B skill-evals/grepai-repo-setup/qualify_standalone.py` with GrepAI 1.1.0 for native initialization, retrieval, update, deletion and private exclusions in a disposable repository.
- It uses a loopback embedding stub and an owned temporary watcher, with no production index or model call.
- With native GrepAI 1.1.0 and 1.2.0, a preexisting nested negation blocked preparation before embedding. A negation added during initialization blocked publication. The normal fixture still returned the expected source and excluded the private marker.
- The Doctor fixture verified workspace listing, a model inventory request and local metadata reads while the watcher was active. Configuration and index bytes stayed identical and the watcher remained live. GOB lock creation from `status --no-ui` was observed separately in isolated diagnostic probes for both versions.
- Each propagation check has a 90-second deadline so deletion near the previous 30-second deadline can be observed.
- This qualifies the native pipeline, not semantic quality, an Ubuntu clean install or a fresh Codex client.

## Public release qualification

The observations below belong to the admitted v0.2.1 candidate. The v0.2.2
follow-up clarifies GrepAI/Greppy ownership and standalone/shared routing; its
runtime helper is unchanged. No new native qualification is claimed for that
documentation update.

- An isolated Ubuntu 24.04.5 LTS amd64 container ran GrepAI 1.1.0, Ollama 0.40.3,
  and the pinned BGE-M3 manifest. Release checksums matched. A local embed
  call returned a finite, nonzero 1024-dimensional vector.
- A project-local Codex install with Skills CLI 1.5.23 was used for preview,
  first apply and repeat apply. The existing project ignore file and prepared
  configuration stayed byte-identical where expected.
- Native CLI search matched the fixture at lines 1–3. The owned watcher
  propagated the update and deletion and excluded the private sentinel.
- In a fresh Codex CLI 0.174.0 app-server session, `skills/list` discovered the
  installed skill. The native MCP tool call to the root-bound GrepAI server
  returned the expected source. This checks discovery and access through Codex.
  Model-driven invocation and other hosts remain outside this run.
