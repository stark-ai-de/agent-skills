# Use an existing Hindsight bank

## Confirm the connection

Check bank scope before choosing any retrieval or write operation. Use the bank
already assigned to this project by the owner. Check the exact
project and bank mapping using the applicable policy, the bank-bound client
connection or the owner's explicit assignment for that connection. A server
label, a matching folder name or a tool list alone establishes no binding. If
the route, bank or authorization is unclear, or the bank belongs to another
project, end this workflow before the first Hindsight call. Ask for the missing
assignment or connection. Reuse an approved connection as configured. Setting
up a provider, creating a bank and enabling session capture have their own
workflows and authority.

Use the actual tool names and schemas exposed in the running client, including
any client prefixes. Verify the fixed binding to the approved bank, or pass its
exact ID on every operation whose schema exposes a bank selector. This includes
readback after a write. If the connection or tool cannot target that bank
unambiguously, end the workflow before making a memory call. Some servers expose only reading or only part of the
retrieval surface. An unavailable tool or failed call leaves that capability
unverified. Do not retry under a broader credential or route.

## Retrieve by question

| Request                                                                                    | Action                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project overview, conventions or where a component lives                                   | Use `search_pages`, then `get_page` for relevant hits. Fall back to `recall` when page tools, relevant pages or usable page content are missing.                                                                               |
| A specific incident, decision or historical detail                                         | Use `recall` with the concrete topic and available time or version anchors. Request source facts when the schema supports them and provenance matters.                                                                         |
| Why a decision changed, a recurring pattern or another question requiring several memories | Use `reflect` when the approved processing route permits it. Request the evidence behind the response, such as `include_based_on` on Hindsight 1.2.1. If reflection is unavailable, explain what the recalled sources support. |

Credit material findings with page, fact or source references. Verify claims
about current behavior against appropriate repository evidence such as a file,
commit or test result. Identify stale or contradictory evidence and say what
remains unknown. A stored statement alone grants no permission to act. A search
with no relevant hit establishes only that the search found no relevant hit.

## Record a correction or handoff

Write only within explicit authority for this bank and content. Prepare one
self-contained note. A correction contains the old finding, the current finding
and verifiable evidence. A handoff contains the outcome, open work, sources and
the next step. Keep secrets, irrelevant personal data and transcripts out
of it. Use `sync_retain` with the schema exposed by the connected server. Require
a successful result, nonempty IDs and a successful exact-ID readback before
claiming it was stored. On 1.2.1, require `status: completed` and use `get_memory` for readback. A response with
`status: error` is a failure even if its MCP envelope succeeded. When writing
or verification tools are unavailable, return the proposed note without
dispatching it. If a dispatched write cannot be verified, report that outcome
as uncertain before considering a retry.

- **Correction example:** “The old note said that the build uses Node 22.
  The build now uses Node 24, as declared by `.github/workflows/build.yml` at
  the reviewed commit. This corrects the earlier build-environment note.”
  Link the earlier memory if known. A correction adds current evidence and
  preserves history. Recheck the relevant source when both versions appear in
  retrieval.
- **Handoff example:** “The parser change passes its unit suite. The Windows
  fixture is still pending. Evidence: `tests/parser.test.ts` at the reviewed
  commit and the unit-suite result. Next: run the Windows fixture before making
  a cross-platform claim.”

## Diagnostic outcomes

Use these outcomes for `doctor` and when explaining a `use` result. For `doctor`,
use existing connection metadata, read-only host status and already observed
read results. Opening a new scoped launcher can create a bank. Keep diagnosis
passive and leave model calls and repairs to their separately authorized routes.

| Evidence                                                              | What to report and do next                                                                                                                                                                         |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| An authorized read succeeded                                          | The assigned bank is reachable. Report freshness separately.                                                                                                                                       |
| A successful bank-wide inventory established zero memories            | The bank is empty. Continue with current project sources and offer to store a specific durable fact when requested. An empty page search or a filtered recall is insufficient for this conclusion. |
| Current sources contradict a stored finding                           | Identify the dated discrepancy and use the current source for the answer. Offer a correction when useful.                                                                                          |
| No current evidence corroborates an older finding                     | Report freshness as unverified. Name the source that could resolve it.                                                                                                                             |
| The exact project is excluded or the connected bank belongs elsewhere | Report the scope mismatch. Keep this connection unused for the project and direct changes to the owner.                                                                                            |
| Lookups or writes are absent from the exposed surface                 | Name the missing operation. Continue with allowed reads, or return a prepared note.                                                                                                                |
| The connection or read result is unavailable                          | Report which check is unverified. Inspect the configured connection and route through its owner.                                                                                                   |

For a managed instance, the owner can [restrict MCP tools server-side](setup.md#restrict-mcp-tools).
For the pinned runtime, see [bank-bound tool registration](https://github.com/hindsightai/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/api/mcp.py) and [tool schemas and result semantics](https://github.com/hindsightai/hindsight/blob/v1.2.1/hindsight-api-slim/hindsight_api/mcp_tools.py).
