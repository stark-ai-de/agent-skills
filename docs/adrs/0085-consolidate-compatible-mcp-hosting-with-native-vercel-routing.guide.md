# ADR-0085: Consolidate compatible MCP hosting with native Vercel routing

ID: ADR-0085
Title: Consolidate compatible MCP hosting with native Vercel routing
Status: Accepted
Date: 2026-12-09
Owner: stark-ai-de
Scope: repository
Category: repository-architecture
Tags: mcp, vercel, hosting, compatibility
Applies when: Consolidating hosted MCP functions and review assets.
Adoptable: false
Variant: Guide
Canonical variant: Long
Supersedes: None
Superseded by: None
Guide verified: 2026-12-09
Gist: Use one Vercel project for compatible MCP services and static review assets.

Variants: [Short](0085-consolidate-compatible-mcp-hosting-with-native-vercel-routing.short.md) · [Long, canonical](0085-consolidate-compatible-mcp-hosting-with-native-vercel-routing.long.md) · **Guide**

This guide is non-normative. [Long](0085-consolidate-compatible-mcp-hosting-with-native-vercel-routing.long.md) is authoritative.

## How to apply

Connect the repository root in Vercel and use the build and output settings in
[`vercel.json`](../../vercel.json). Use a protected Git deployment for the pilot and turn off
automatic assignment of production domains before connecting the production branch. Keep the existing
Focus and Developer Tools domains on their source projects during qualification.

Configure the existing Focus Redis and origin settings on the target project. Include the retained
Focus hosts and `mcp.stark-ai.de` in `ALLOWED_HOSTS`. Keep the old public origin for existing Reader
installations. Configure the two exact portal challenge values independently as
`FOCUS_OPENAI_APPS_CHALLENGE` and `DEVELOPER_OPENAI_APPS_CHALLENGE`.

## Verification

1. Confirm the Vercel build is from the exact commit tested by CI and record its deployment ID.
2. On the deployment URL, observe `/focus/mcp` with
   `packages/focus-mcp/scripts/qualify-endpoint.mjs --git-observation`, supplying that URL, the
   deployment ID and the commit. Use `--protected` for the protected preview. The check calls both
   Focus tools, verifies the bytes of all retained Reader resources and confirms readiness remains
   unchanged. Save the `git-deployment-observation` record. Confirm the Developer Tools inventory
   separately at `/developer/mcp`.
3. Check both legacy challenges on their intended hosts before moving each domain. Confirm the
   submitted review URLs return HTTP 200 and accept byte ranges with HTTP 206. Compare the new and
   old MP4 digests. Leave the old review project serving any submitted URL that still depends on it.
4. Promote the observed deployment by ID after approval. Re-run the Focus command with
   `--git-observation` on the public URL and the same expected deployment ID and commit. This repeats
   the full tool, retained-resource and stable-readiness checks on `/focus/mcp` or the retained `/mcp`
   alias. Check the Developer Tools route and retained aliases. If a move breaks a client, restore
   that domain to the last compatible project or deployment and repeat its public checks.

Record tool schema, formatter version, Reader URI and digest from the observation alongside the
plugin ZIP digest. A Git observation does not attest a prebuilt service archive and cannot replace
the signed deployment qualification required by plugin packaging and rollback. Retain the protected
service workflow and its default qualification mode with the attested `--serviceDigest` for those
release operations. Test Chat and Work when the package or UI changes. Ads and Server Connector keep
their existing deployments until issuer, refresh, credentials and private source boundaries are
verified on a supported common setup.

## Revisit

Revisit when a provider constraint or measurable support burden changes the chosen boundary.
