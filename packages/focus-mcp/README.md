# stark AI Focus MCP

Remote, anonymous, read-only MCP service for the Focus Reader. It exposes `format_text`, `open_reader`, and the immutable `ui://stark-ai-focus/reader/1.0.5.html` MCP App resource.

## Runtime

The public release endpoint is `https://focus-mcp.stark-ai.de/mcp`. Keep the legacy Vercel host in `ALLOWED_HOSTS` for prior test installations and use the official HTTPS origin in `FOCUS_UI_DOMAIN` and `FOCUS_MCP_PRODUCTION_ORIGIN`.

To verify the domain in the OpenAI portal, set the exact challenge value in the Vercel Production variable `OPENAI_APPS_CHALLENGE`. Deploy and verify the official host returns the exact plain-text body at `/.well-known/openai-apps-challenge` before connecting the draft.

Node.js 24.18.0 or later is required. The service listens on `PORT` and exposes Streamable HTTP at `/mcp`; TLS is terminated by Vercel. `/readyz` verifies the bundled worker, Reader and provenance before reporting build versions. Production accepts Vercel's trusted deployment/branch/production host variables plus optional exact custom domains in `ALLOWED_HOSTS`; configure `ALLOWED_ORIGINS` and `FOCUS_UI_DOMAIN` explicitly.

Source passages and formatted results are processed in memory only. Do not enable request-body logging, response-body logging, payload tracing, crash payload capture, or ingress body capture. The service deliberately has no content database, response cache, account identifier, or content fingerprint.

## Rate budget

All Reader instances for one environment share a single 60-second fixed window. The first accepted call starts the window. Each validated `open_reader` or `format_text` that obtains a local worker slot reserves one count before formatting. Initialization, discovery, resource reads and readiness leave the count untouched. The initial `RATE_LIMIT_PER_MINUTE` is 120 across the service. Set the same positive integer on all replicas and qualify it against measured worker capacity before rollout.

Configure these server-side environment variables on every deployment serving the same traffic, including rollback targets.

| Variable                     | Value                                                                                                                   |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `UPSTASH_REDIS_REST_URL`     | HTTPS endpoint of a shared writable Redis-compatible REST store with atomic `EVAL` support                              |
| `UPSTASH_REDIS_REST_TOKEN`   | Server-side bearer credential for that store                                                                            |
| `FOCUS_RATE_LIMIT_NAMESPACE` | Stable, environment-specific name of 1–64 letters, digits, underscores or hyphens, shared by every replica and revision |

The store receives one key derived from the configured namespace and holds only an expiring integer. The application sends no passages, user identifiers, forwarding headers or request IDs. Exhaustion returns `busy` with the remaining window duration and HTTP 429 with `Retry-After` rounded up to seconds. A missing configuration, invalid reply or store outage returns `unavailable` and HTTP 503. Mixed MCP batches retain individual results. Store requests time out after one second and never retry automatically.

The local integration test starts two Reader processes against one disposable Redis/Valkey instance using an authenticated loopback TLS adapter. Running the package tests requires OpenSSL and either `redis-server` with `redis-cli` or their Valkey equivalents. The regular package build produces the Reader and worker artifacts used by the test.

## Validation and release

Run `pnpm run validate:focus-mcp` from the repository root. The behavioral UI test launches Chrome or Chromium and accepts its executable through `CHROME_BIN`. Keep the prior Reader resources in `resources/retained.json` and assign a new URI whenever UI bytes change.

The protected service workflow has two stages. Run `prepare` on the service tag to produce the complete Vercel output archive and its SHA-256. An authorized `deploy` consumes those exact bytes using the preparation run ID and approved digest. The workflow qualifies both tools and each retained UI before and after promotion. Configure the canonical HTTPS origin through `FOCUS_MCP_PRODUCTION_ORIGIN`.

For a plugin release, place the signed service qualification and rollback rehearsal files beside the dated Chat and Work observations. Record each host's version, observation time, negotiated protocol and exact ZIP SHA-256 together with the service endpoint, deployment ID, source revision, service digest, Reader URI and resource digest. The release workflow checks those observations against the active service and the archive from the admitted skills.

### Pending release integration

PR #236 prepares service `0.1.7` and Reader `1.0.5` for the controller and import cleanup, retaining the exact resources from `1.0.0` through `1.0.4`. Merge #212 afterward: its additional runtime changes must use service `0.1.8` and Reader `1.0.6`, retaining the exact `1.0.5` resource prepared here. Do not replace this resource with #212's previously prepared `1.0.5` digest. Release preparation does not deploy the service.

### Recover an interrupted rollback rehearsal

A normal rollback leaves the signed target active. Use this recovery procedure only when the interrupted run supplied both `candidate_qualification` and `zip_sha256`. Cancellation or a hard runner timeout can occur after the alias moves and before candidate restoration completes.

1. Confirm the run has stopped and check for subsequent production operations. In the Vercel team `servrox-solutions`, verify the project ID against the protected `VERCEL_FOCUS_MCP_PROJECT_ID`, and inspect the deployment currently serving `FOCUS_MCP_PRODUCTION_ORIGIN`. Reconcile any newer release or unexpected deployment with its operator before changing the alias.
2. From the workflow's exact repository revision, set `CANDIDATE` to the tracked qualification path from that run. Confirm its `endpoint` equals the protected origin's `/mcp` URL. Run `node packages/focus-mcp/scripts/check-rollback.mjs --receipt "$CANDIDATE" --protected --endpoint "$(jq -er .deploymentUrl "$CANDIDATE")/mcp"` to verify its attestation, deployment ID and Reader on the immutable URL. Confirm that deployment ID belongs to the verified production project.
3. If the alias still serves the rehearsal target, promote the verified candidate with `vercel promote "$(jq -er .deploymentId "$CANDIDATE")" --yes --scope servrox-solutions` under the authorized production account. If it already serves the candidate, skip promotion.
4. Qualify the public alias with `node packages/focus-mcp/scripts/check-rollback.mjs --receipt "$CANDIDATE" --endpoint "${FOCUS_MCP_PRODUCTION_ORIGIN%/}/mcp"`. A release requiring signed rehearsal proof needs a successful protected rehearsal run.
