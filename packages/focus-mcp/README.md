# stark AI Focus MCP

Remote, anonymous, read-only MCP service for the Focus Reader. It exposes `format_text`, `open_reader`, and the immutable `ui://stark-ai-focus/reader/1.0.0.html` MCP App resource.

## Runtime

Node.js 24.18.0 or later is required. The service listens on `PORT` and exposes Streamable HTTP at `/mcp`; TLS is terminated by Vercel. `/readyz` verifies the bundled worker, Reader and provenance before reporting build versions. Production accepts Vercel's trusted deployment/branch/production host variables plus optional exact custom domains in `ALLOWED_HOSTS`; configure `ALLOWED_ORIGINS` and `FOCUS_UI_DOMAIN` explicitly. `RATE_LIMIT_PER_MINUTE` is a deployment-instance budget, not a per-user quota.

Source passages and formatted results are processed in memory only. Do not enable request-body logging, response-body logging, payload tracing, crash payload capture, or ingress body capture. The service deliberately has no database, response cache, account identifier, or content fingerprint.

## Validation

Run `pnpm test`, `pnpm test:ui`, `pnpm typecheck`, `pnpm build`, and `pnpm test:pack`. The independent Vercel project uses `packages/focus-mcp` as its Root Directory and `pnpm run build` as its build command. Configure the production domain and allowlists as environment variables, and retain the generated `dist/format-worker.js`, Reader resource and provenance file in the function bundle. Treat the immutable Vercel deployment ID plus Git revision as the service build; hash the qualified deployment artifact for the `serviceDigest` receipt. Verify Inspector negotiation, cold/warm latency, load/deadline behavior, HTTPS, rollback, and retained UI resources before binding a plugin candidate.
