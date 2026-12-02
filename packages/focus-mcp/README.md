# stark AI Focus MCP

Remote, anonymous, read-only MCP service for the Focus Reader. It exposes `format_text`, `open_reader`, and the immutable `ui://stark-ai-focus/reader/1.0.2.html` MCP App resource.

## Runtime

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
