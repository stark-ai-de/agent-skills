# Publishing

This repository is published by pushing it to a public GitHub repository. There is no separate registry publish step.

## Public Repository

The public repository is expected to be:

```text
stark-ai-de/agent-skills
```

Recommended GitHub description:

```text
Public Agent Skills for Codex operations, Cursor operations, Claude operations, repo maintenance, skill maintenance, productivity, and engineering workflows.
```

Recommended GitHub topics:

```text
skills
agent-skills
codex
cursor
openai-codex
claude-code
anthropic-claude
ai-agents
repository-maintenance
developer-tools
workflow-automation
pr-review
release-management
adr
```

Use:

```bash
npx skills@latest add stark-ai-de/agent-skills --list
npx skills@latest add stark-ai-de/agent-skills --skill codex-memory-curator codex-spec-interviewer bionic-reading focus-mode animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams grepai-repo-setup hindsight-project-memory openai-advertiser-api telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a codex -y
npx skills@latest add stark-ai-de/agent-skills --skill cursor-memory-curator cursor-spec-interviewer bionic-reading focus-mode animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams grepai-repo-setup hindsight-project-memory openai-advertiser-api telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a cursor -y
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator claude-spec-interviewer bionic-reading focus-mode animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams grepai-repo-setup hindsight-project-memory openai-advertiser-api telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a claude-code -y
npx skills@latest add stark-ai-de/agent-skills --skill codegraph-ast-grep visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill codex-spec-interviewer visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill codex-memory-curator visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass visual-reports -g -a cursor
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams visual-reports -g -a cursor
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams visual-reports -g -a claude-code
npx skills@latest add stark-ai-de/agent-skills --skill animated-readme-logo visual-reports -g -a codex
npx skills@latest add stark-ai-de/agent-skills --skill animated-readme-logo visual-reports -g -a cursor
```

For Pi, follow the [project scope and duplicate checks](../README.md#agent-memory-for-pi) and choose **Project** when prompted.

```bash
npx skills@1.5.23 add stark-ai-de/agent-skills --skill grepai-repo-setup codegraph-ast-grep hindsight-project-memory karakeep-knowledge -a pi --copy
```

The Codex release bundle is an explicit, ordered allowlist in [`plugins/stark-ai-developer.source.json`](../plugins/stark-ai-developer.source.json); category membership and directory discovery do not add skills implicitly. The standalone commands above remain individually scoped so runtime-specific skills are never selected by inference.

Install Claude Code public skills project-locally or globally with the skills CLI:

```bash
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator claude-spec-interviewer animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams telegram-serverless karakeep-knowledge jev-capability-advisor -a claude-code -y
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator claude-spec-interviewer bionic-reading focus-mode animated-readme-logo architecture-compass architecture-zoom code-quality codegraph-ast-grep drawio-diagrams grepai-repo-setup hindsight-project-memory openai-advertiser-api telegram-serverless karakeep-knowledge jev-capability-advisor visual-reports -g -a claude-code -y
```

Avoid `--skill '*'` scoped to one runtime: the wildcard also selects runtime-specific skills for the other runtime, such as `cursor-spec-interviewer` and `claude-spec-interviewer` for Codex.

The `-a` option selects the installation host, not the skill's target runtime. An intentionally cross-host install preserves the target-specific evidence and output contract while adapting collaboration controls to the selected host.

`--list` is a discovery check only. It does not install skills and should not be treated as a skills.sh indexing trigger. skills.sh ranks and discovers repository pages from anonymous successful-install telemetry when telemetry is enabled. A root `skills.sh.json` customizes display after the repository has been seen by that service.

## Local Smoke Test

From the repository root:

```bash
pnpm run validate
pnpm run list
pnpm dlx skills@1.5.23 add ./skills --list
pnpm run smoke:fingerprint
pnpm run smoke:install
```

`pnpm run smoke:fingerprint` reads the exact candidate set without copying or changing repository state. Its deterministic SHA-256 binds each sorted repository-relative path, normalized permission mode, byte size, and content hash. Run it immediately before and after the broader gates used by a validation receipt and require an exact match.

`pnpm run smoke:install` creates a temporary candidate copy from existing Git-indexed files plus non-ignored untracked files through the same selection and safe-read pipeline. Before copying, it checks every repository-relative path component with `lstat`, rejects parent or leaf symlinks, identity-checks each open file before and after reading, and stages regular files transactionally so a rejected candidate exposes neither external bytes nor a partial destination. It emits the fingerprint of the bytes it actually copied. It excludes `.git/`, local agent state, private `docs/specs/do-not-publish/` content, lock state, dependencies, and generated build or temporary directories even if such a path is indexed. It requires the CLI's `Available Skills` output to equal the public `skills/` catalog exactly, then performs disposable project-local Codex, Cursor, Claude Code, and Pi installs. It checks each destination and compares the four Pi payloads with their sources, individually and together, before removing only its own temporary tree. Telemetry is disabled and no global skills are installed.

Do not publish, push, tag, send telemetry-triggering installs, or install globally unless the maintainer explicitly asks for that action.

Test the changed public skill locally after approval:

```bash
pnpm dlx skills@1.5.23 add ./skills --skill codegraph-ast-grep -a codex --copy -y
```

### Requested PR previews

The separate `stark-ai-de/agent-skills-preview` repository deploys an explicitly requested open PR through `pages-preview.yml`, with inputs `pr` and its exact `source_sha`. It replaces that preview site's latest snapshot, not production Pages.

To check the same build locally, set `AGENT_SKILLS_PREVIEW_PR` and `AGENT_SKILLS_PREVIEW_SHA` together when running `pnpm run validate:site`. Assets, navigation and manifest URLs use `/agent-skills-preview/pr-<number>/`; source links use the pinned SHA. Preview HTML is `noindex, nofollow`, robots disallows crawling and no sitemap is emitted. Without those variables, the production build retains `/agent-skills/` and its normal indexing metadata.

After deployment, verify `preview.json` against the PR head, then check that CSS/JavaScript load and the benchmark interactions work. A successful deployment receipt alone does not prove the page works.

## Repository Settings

Keep the repository public before claiming public install readiness. Keep default workflow permissions read-only and grant write permissions only on the release jobs that need them.

Expected settings:

- default branch: `main`
- delete branch on merge: enabled
- wiki: disabled
- issues: enabled
- workflow default permissions: read
- `main` ruleset: require PRs, require `validate`, require resolved review threads, block deletion, and block force pushes

Do not change GitHub settings, publish releases, push tags, or install globally unless the maintainer explicitly asks for that action.

## First Public Release Checklist

- README has the public catalog boundary.
- README explains the incubator and skill-eval roots.
- LICENSE exists.
- SECURITY.md exists.
- CONTRIBUTING.md exists.
- CHANGELOG.md exists.
- AGENTS.md exists.
- `docs/adrs/` exists with initial ADRs.
- Every public and incubator skill has `SKILL.md`.
- Every public and incubator skill name matches its folder name.
- Every public and incubator skill follows agentskills.io naming constraints.
- Every description explains what the skill does and when to use it.
- No private names, URLs, secrets, or customer details are present.
- No destructive scripts are present.
- Published upstream skills are not vendored under `skills/`.
- Incubator skills use `metadata.internal: true` and are not discoverable through the public install path by default.
- Project-local helper skills under `.agents/skills/` and local `skills-lock.json` files are ignored.
- Category README files exist and match `SKILL.md` frontmatter.
- Clean-copy smoke install passes without listing project-local helper skills.
- `pnpm run validate` passes.
- `pnpm dlx skills@1.5.23 add ./skills --list` works from the local checkout.
- At least one promoted skill can be locally installed after maintainer approval.
- GitHub Actions validation and publish release workflows are configured.

## Release Process

Feature pull requests record component impact. Release Please prepares the root
catalog version in a separate draft pull request, and GitHub Release publication
runs behind the protected `release` environment on `main`.

### Public plugin skills

Every skill entry point in a public plugin needs a matching standalone source in the public catalog. Run `pnpm run validate:skills` before release. Development packages can still use candidates, and internal references stay inside their owning skill. See [ADR-0090](adrs/0090-require-standalone-skills-for-public-plugin-releases.short.md) ([Long, canonical](adrs/0090-require-standalone-skills-for-public-plugin-releases.long.md) · [Guide](adrs/0090-require-standalone-skills-for-public-plugin-releases.guide.md)).

### Record impact in the feature PR

Public skill versions are independent from the repository package version:

- New promoted skills may start at `metadata.version: "0.1.0"`.
- Changed promoted skills must increase their own `metadata.version`.
- Unchanged promoted skills keep their existing `metadata.version`.
- A bundled-skill or bundle-membership change also increases `plugins/stark-ai-developer.source.json` and every selected OpenAI release profile that carries the changed skills. Profiles that inherit the bundle version advance with it; unchanged profiles outside `openai.releaseProfiles` need no version bump.
- The feature PR does not change the root package version,
  `.release-please-manifest.json`, or add a root release heading.

Record or inspect the intended component impact without changing root release
files:

```bash
pnpm run release:manage -- impact --kind patch --skill architecture-compass
pnpm run release:intent -- --base-ref origin/main
pnpm run release:validate -- --base-ref origin/main
```

`scripts/release/prepare-release.mjs` intentionally refuses local version
writes. Release Please is the sole generator of the root release change.
Historical `## vX.Y.Z - date` headings and new Release Please headings are both
valid; historical sections and the existing `## Unreleased` section remain
unchanged in the generated PR.

Release Please uses GitHub-generated changelog notes to summarize merged pull
requests rather than intermediate branch commits. Keep each PR title accurate
for its final behavior; removed experiments must not be advertised as shipped
features. Conventional Commits still determine the version. The changelog parser
preserves GitHub's internal headings such as `What's Changed` within their
version section, while release validation protects all existing changelog bytes.

### Generate the release PR

After feature work merges, the `Release Please` workflow uses a repository-scoped
GitHub App token with Contents, Pull requests, and Issues write permissions. The
App needs no webhooks. It creates or updates a draft titled
`chore(release): release <version>`. The PR changes exactly:

- `.release-please-manifest.json`;
- `package.json`;
- `CHANGELOG.md`.

Before the App private key is used, a credentialless preflight requires the
workflow definition, checkout, event ref, workflow SHA, and remote branch tip to
be the same protected `main` revision. A manual dispatch from another branch or
tag therefore fails before GitHub creates the write-capable App token.

Pull-request validation matches the configured App ID against GitHub's canonical
App-bot actor payload, requires the repository-local Release Please branch and
exactly one App-bot-authored head commit with GitHub's valid signature, then
validates the complete three-file transformation. Unknown actor metadata fails
closed. Publication repeats the merged-PR provenance check against the exact
candidate commit.

The baseline is `0.20.1`; `v0.20.0` remains unpublished and the first generated
catalog release is `v0.21.0`. `skip-github-release: true` reserves tags and
GitHub Releases for the reconciliation workflow. Merging a generated release PR
does not run Release Please again.

While the manifest remains at the `0.20.1` bootstrap baseline, the workflow
selects `release-please-config.v0.21.0.json`. That manifest configuration sets
the package-local `release-as: 0.21.0` value that Release Please actually reads
in manifest mode. After the manifest advances, the workflow selects the normal
`release-please-config.json`, so later versions return to Conventional Commit
calculation. Generated PR validation independently rejects any first version
other than `0.21.0`.

Release Please labels an open draft `autorelease: pending`. After publication
and evidence dispatch, the protected publisher uses a new repository-scoped App
token to add `autorelease: tagged` and remove `autorelease: pending` for that
exact generated PR. A failed dispatch or label transition keeps the run failed
and is safe to retry; it cannot silently unlock the next generated release PR.
If `main` advanced after the candidate was validated, recover a transient
failure through **Actions → 🚀 Publish Release → original run → Re-run jobs** or
`gh run rerun <original-run-id>`. A normal new
`pnpm run release:manage -- publish --confirm` dispatch always targets current
`main` and is not a retry of the older candidate.

If an immutable workflow-code defect blocked the original run before any target
tag or GitHub Release existed, use the narrower recovery route:

<!-- prettier-ignore -->
[ADR-0053](adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.short.md) ([Long, canonical](adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.long.md) · [Guide](adrs/0053-recover-unpublished-releases-through-protected-replacement-candidates.guide.md))

Merge only the reviewed recovery controller, validation, runbook, and
successor-ADR files, then dispatch a read-only plan with the original full
generated-release merge SHA:

```bash
pnpm run release:manage -- publish-plan \
  --recovery-release-sha ORIGINAL_RELEASE_SHA \
  --confirm
```

The recovery preflight authenticates the original Release Please App-owned PR,
requires successful hosted `Validate` runs for its exact head and merged
origin, proves a bounded allowed diff to the exact protected current `main`,
verifies unchanged root release inputs, and requires the target tag and Release
to be absent. Readiness then requires a fresh successful `Validate` run for the
replacement and byte-identical hosted ZIPs from both revisions. Each metadata document must identify its own commit
while retaining the same release, plugin, archive profile, sizes, and digests.
The replacement SHA—not the origin—becomes the tag, release-subject,
workflow/source-digest, and environment-approval revision. Any ambiguity blocks
before the write-capable job.
Create both labels in **Settings → Issues → Labels** before the first dispatch;
`setup-check` is read-only and fails if either label is absent.

### Publish Release

Merging the generated release PR changes `.release-please-manifest.json` on
`main` and starts `Publish Release`. A manual `dry_run: true` dispatch remains a
read-only readiness option.

The readiness job has read-only permissions. It binds the workflow and hosted
`Validate` to the exact generated-release SHA. It downloads the required
`openai-skills-only.zip`, `openai-tools.zip`, `portable.zip` and `release-subject.json`
artifacts, plus the optional ZIPs named in the release subject. It verifies those
bytes and computes the remote plan without extraction or repacking. The SHA
must remain equal to or an ancestor of the currently observed protected `main`;
later feature commits belong to the next release cycle and do not invalidate a
waiting approval. Diverged, removed, or unprotected candidates fail closed. The
write-capable `publish` job is the only job targeting `environment: release`;
it waits for approval before it can attest, tag, upload, or publish. Before the
first API mutation it verifies that the environment exists, has a required
reviewer, uses exactly one custom deployment-branch policy named `main`,
confirms that `main` is protected, and disables administrator bypass.

Each plugin's version is compared with its published predecessor before release.
A changed package needs a higher version. An identical package can be reused
at the same version. A lower version is rejected. Developer, Developer Tools
and Portable use the last published catalog release. Focus and Ads use their
own published package baselines. Independently published packages check the
history of their GitHub or npm destination.

### Post-release evidence and lifecycle lanes

`dry_run: true` never creates an artifact, attestation, tag, release, or asset.
A real publish may resume a matching tag or draft, uploads only missing exact
subjects, never replaces a named asset, and publishes the completed draft last
with `make_latest=true`. A published target is satisfied only when
`/releases/latest` returns the same release ID and tag. All selected ZIPs are
attested. The reconciler creates annotated tag objects and refs through the
authenticated GitHub Git API; checkout credentials are never persisted.
`v0.20.1` is the explicit legacy two-asset boundary; `v0.21.0` through
`v0.31.0` require the historical three assets. From `v0.32.0` the four direct
assets form the required set. Release-subject schema 3 adds the selected plugin ZIPs to that set. For a historical two-ZIP release, an exact mutable release
may accept a missing validated JSON without a valid ZIP attestation only when both exact
ZIP assets have creation timestamps strictly before publication; after upload,
the JSON timestamp must be strictly later. Equal, missing, or invalid timestamps
block. A missing ZIP additionally requires its existing valid Publish Release
attestation. Immutable, ambiguous, mismatched, non-latest, or unknown states
fail closed. No published repair creates a new attestation, and
`gh release upload --clobber` is prohibited.

The [`Post-release Evidence`](../.github/workflows/post-release-evidence.yml)
workflow is `workflow_dispatch`-only. `Publish Release` explicitly dispatches it
through protected `main` whenever `post_release_dispatch_required=true`, after
both first publication and an allowed repair. Before checkout it resolves the
current default branch through the GitHub
API, requires protected `main`, and binds `github.workflow_ref` and
`github.workflow_sha` to that branch head. The tracked
[`prepare-release-subjects.mjs`](../scripts/release/prepare-release-subjects.mjs)
wrapper runs the tag-local [`verify-release-reproducibility.mjs`](../scripts/release/verify-release-reproducibility.mjs)
script and translates the legacy evidence format used by historical tags.
Hosted `Validate` builds and uploads the required artifacts and any selected
optional ZIPs on `main`. `Publish Release` downloads those exact bytes for
attestation and publication; it does not require a local packaging workflow.
The local `pnpm run build:release-subjects` command
writes to `dist/release-subjects/` using the same script and is only a manual
backup if the hosted artifact is unavailable. Post-release jobs rebuild from
the exact release tag. The workflow downloads the published ZIPs and, from
`v0.21.0`, the hosted `release-subject.json`. ZIP bytes must match the tag-bound
subjects. Hosted JSON is compared semantically with the tag rebuild: commit,
versions, clean state, archive profile, ZIP sizes, and digests must match; JSON
byte equality and a pre-populated tag in the hosted JSON are not required. It
verifies attestations against the downloaded ZIPs,
files, the release commit, `refs/heads/main`, and the unique
`publish-release.yml` signer workflow, and uploads a sanitized receipt carrying
the protected verifier identity. Attestations made by `attest-release.yml` do
not satisfy this publication-pass contract.
Historical `v0.19.1` is explicitly retrospective and not
pre-publication-attested; no current branch output may be used to upgrade that
historical status.

After the protected `publish` job succeeds, its read-only `release-completion`
job polls for up to ten minutes at 15-second intervals. It checks the annotated
tag and exact release commit, the selected assets and their subject-bound
digests, successful exact-tag Post-release Evidence after the latest release
mutation, final Release Please labels, and both duplicate-free Developer OpenAI
handoffs. For each selected OpenAI plugin, Publish creates one handoff
issue per version with its ZIP link and SHA-256. Upload that ZIP in
the OpenAI portal. The post-release receipt identifies all selected archives.
It has no write permissions and does not use the `release` environment. A red
completion job does not roll back an already-published release: repair or retry
Post-release Evidence, then rerun only failed jobs with
`gh run rerun <run-id> --failed`.

Use the [post-release receipt schema](../skill-evals/stark-ai-developer/evidence/post-release-receipt.schema.json)
and `pnpm run validate:post-release-receipt -- --file <receipt.json>` when
reviewing a receipt. Receipts remain workflow artifacts and are not committed.
Schema v1 keeps a common client/lifecycle envelope for sanitized validation;
archive receipts use `not_a_client_lifecycle_receipt`.

Feature impact means a pull request changed a skill or bundled plugin and raised
the affected component versions without creating root release files. Generated
release intent means Manifest, Root-Package, and one Changelog release section
changed together and no other files changed. Pull request validation checks both
contracts and runs root release validation only for the generated release PR.

GitHub Actions job summaries name the next operator follow-up after each run.

### GitHub Actions workflows

The maintained workflows shown in Actions are:

| Workflow                                                                   | Purpose                                           | Trigger                                 |
| -------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------- |
| [✅ Validate](../.github/workflows/validate.yml)                           | Repository checks and release-subject preparation | Pull request, push to `main`, manual    |
| [🌐 GitHub Pages](../.github/workflows/pages.yml)                          | Build and deploy the skill catalog                | Relevant push to `main`, manual         |
| [📝 Release Please](../.github/workflows/release-please.yml)               | Create or update the draft release PR             | Push to `main`, manual                  |
| [🚀 Publish Release](../.github/workflows/publish-release.yml)             | Publish, then verify the complete release handoff | Release-manifest push to `main`, manual |
| [🧾 Post-release Evidence](../.github/workflows/post-release-evidence.yml) | Verify published archives and attestations        | Publisher dispatch or manual            |
| [🔏 Attest Release Archives](../.github/workflows/attest-release.yml)      | Attest archives for an exact tag                  | Manual                                  |

Workflow filenames and job IDs are stable automation identifiers. Release run
titles retain their existing format because recovery and evidence lookup match
them exactly, including historical runs.

### CLI and GitHub web equivalents

All local commands dispatch hosted workflows or APIs; none creates a local tag
or release. Hosted mutations require `--confirm`.

| CLI                                                                                     | GitHub web equivalent                                                                                                                                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm run release:manage -- status`                                                     | Open **Actions** and **Releases**.                                                                                                                                                                                                                                                                                                     |
| `pnpm run release:manage -- setup-check`                                                | Configure `RELEASE_PLEASE_APP_CLIENT_ID` for token creation, numeric `RELEASE_PLEASE_APP_ID` for provenance, and the private-key secret; create `autorelease: pending` and `autorelease: tagged`; then configure **Settings → Environments → release** with a required reviewer, one custom `main` branch policy, and no admin bypass. |
| `pnpm run release:manage -- impact --kind patch\|minor\|breaking [--skill NAME]`        | Review the feature diff and affected component versions.                                                                                                                                                                                                                                                                               |
| `pnpm run release:manage -- release-pr --confirm`                                       | **Actions → 📝 Release Please → Run workflow**.                                                                                                                                                                                                                                                                                        |
| `pnpm run release:manage -- publish-plan [--recovery-release-sha SHA] --confirm`        | **Actions → 🚀 Publish Release → Run workflow**, `dry_run=true`; paste the original full release SHA only for ADR-0053 controller-defect recovery.                                                                                                                                                                                     |
| `pnpm run release:manage -- publish [--recovery-release-sha SHA] --confirm`             | **Actions → 🚀 Publish Release → Run workflow**, `dry_run=false`; omit the SHA for an ordinary current generated-release candidate, or repeat the plan-proven recovery SHA.                                                                                                                                                            |
| `pnpm run release:manage -- approve --run-id ID [--recovery-release-sha SHA] --confirm` | Open the waiting run/deployment and approve the `release` environment; for recovery, verify the run title and repeat the exact original SHA.                                                                                                                                                                                           |
| `pnpm run release:manage -- post-release --tag vX.Y.Z --confirm`                        | **Actions → 🧾 Post-release Evidence → Run workflow** with the exact tag.                                                                                                                                                                                                                                                              |
| `pnpm run release:manage -- openai-handoff --tag vX.Y.Z`                                | Verify the latest release and newest successful exact-tag Evidence run, then use the two profile-specific asset and portal links it reports.                                                                                                                                                                                           |

Equivalent local release validation:

```bash
pnpm run release:validate
pnpm run release:notes
```

## Release Artifacts

The repository keeps canonical skills and the existing `npx skills` installation
path. Plugin projections and optional standalone archives are generated from the
explicit bundle with the following focused commands:

```bash
pnpm run validate:projections
pnpm run validate:openai-plugin
pnpm run validate:release-descriptor
pnpm run package:openai-plugin
pnpm run validate:archives
pnpm run verify:release-reproducibility
pnpm run verify:supply-chain
pnpm run generate:release-evidence
```

`plugins/stark-ai-developer/` is the portable Agent Plugins projection.
`pnpm run sync:openai-plugin` does not write a repository adapter tree.
The exact local OpenAI-native harness-first fallback path is
`outputs.openaiArchive` in
[`plugins/stark-ai-developer.source.json`](../plugins/stark-ai-developer.source.json).
It is generated from ephemeral adapter staging at package time. The normal
portal handoff sources are the direct `openai-skills-only.zip` and
`openai-tools.zip` assets from the verified GitHub Release; their bytes came
unchanged from successful hosted `Validate` for the exact release commit.
Canonical `agents/openai.yaml` is copied unchanged from each bundled skill into
that archive; the adapter does not generate or overlay skill-local metadata.
`dist/skills/*.zip` contains one skill root per optional standalone archive.
These artifacts do not replace canonical sources. A generated archive is not
by itself proof of public-directory publication. First-publication observations
for the OpenAI plugin live in
[`docs/listing/openai/stark-ai-developer-first-publication.md`](listing/openai/stark-ai-developer-first-publication.md).
Upload each direct GitHub Release asset to its matching existing listing as
specified in [Operator follow-up](#operator-follow-up), not the portable Agent
Plugins zip or a locally rebuilt archive.

GitHub Releases also provide source archives for each tag, and normal
standalone installation uses the skills CLI:

`pnpm run build:release-subjects` writes the same final `openai-skills-only.zip`,
`openai-tools.zip`, `portable.zip`, and versioned `release-subject.json` subject set to
`dist/release-subjects/`; it is the local fallback, not the normal publication
path. The JSON subject is the release contract; standalone skill archives may
retain their own independent checksum files.

`pnpm run generate:release-evidence` is the explicit release-preparation command.
It refreshes
[`docs/listing/openai/stark-ai-developer-release-evidence.json`](listing/openai/stark-ai-developer-release-evidence.json)
with the source commit/tag, projection and manifest hashes, complete archive
inventories, the clean/dirty source state, and a deterministic release-input
tree digest. Portal draft IDs, approval, publication, and client lifecycle
observations remain separate external evidence and are never inferred from this
file. After first publication, sanitized portal observations belong in
[`docs/listing/openai/stark-ai-developer-first-publication.md`](listing/openai/stark-ai-developer-first-publication.md).
The committed evidence recipe may lag listing-asset changes until a maintainer
regenerates it from a clean tagged identity.

Provenance for later GitHub Releases is `Publish Release` plus `Post-release Evidence`; the local
fallback is `pnpm run build:release-subjects`. Annotated GitHub Release tags on this
repository are unsigned today. The existing
`.github/workflows/attest-release.yml` attests archives from an existing tag;
it does not replace that two-stage proof. Do not regenerate freeze JSON except
from a clean exact-tag identity.

The committed repository-local catalog is
[`.agents/plugins/marketplace.json`](../.agents/plugins/marketplace.json),
generated from `plugins/stark-ai-developer.source.json` by `pnpm run sync:agent-plugin`.
Its source path is resolved from the repository root and points to the portable
projection. The skills-only entry uses
`policy.installation: "AVAILABLE"` and `policy.authentication: "ON_INSTALL"`:
current marketplace clients support `ON_INSTALL` and `ON_USE` authentication
triggers, and explicit `ON_INSTALL` is the conservative no-auth representation
until OpenAI documents a distinct no-auth value. Do not copy this file
into a personal marketplace without separately testing the client and path
root.

```bash
npx skills@latest add stark-ai-de/agent-skills --list
npx skills@latest add stark-ai-de/agent-skills --skill codegraph-ast-grep -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill codex-spec-interviewer -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill codex-memory-curator -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill telegram-serverless -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill animated-readme-logo -a codex --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill cursor-spec-interviewer -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill cursor-memory-curator -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill codegraph-ast-grep -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill telegram-serverless -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill animated-readme-logo -a cursor --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill claude-spec-interviewer -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill claude-memory-curator -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill codegraph-ast-grep -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill drawio-diagrams -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill telegram-serverless -a claude-code --copy -y
npx skills@latest add stark-ai-de/agent-skills --skill animated-readme-logo -a claude-code --copy -y
```

For Claude Code release artifacts, verify the source archive includes the two named Claude-operation skills and the explicitly named engineering-workflow skills used by the commands above; do not infer membership from a directory listing. Then verify installation with the `-a claude-code` commands above.

### Manual directory observation

`pnpm run verify:openai-directory` remains a strict, manual diagnostic for the
directory document (`DIR-001`) and public category-catalog membership (`DIR-002`).
It depends on unofficial ChatGPT endpoints. Neither the local aggregate nor
hosted `Validate` fetches them. An access failure provides no identity verdict;
a successful document comparison alone does not prove catalog membership.
Record the observed result and environment separately from publication evidence.

The `ChatGPT Directory Identity` workflow and its composite action were removed
after repeated catalog HTTP 403 failures, including the
[2026-09-25 run](https://github.com/stark-ai-de/agent-skills/actions/runs/36137097513).
On that date, local Bun 1.4.2 reproduced the Cloudflare challenge with the
existing browser User-Agent. Node.js 24.20.0 retrieved both endpoints and the
directory document matched, but the plugin was absent from the returned
Developer Tools catalog (256 entries, no next page). Switching runtimes alone
therefore did not restore the complete check. The manual diagnostic still fails
on access errors or mismatches; investigate current portal and client visibility
before claiming that publication or installation is available.

## Operator follow-up

GitHub Actions job summaries point here after a run. These checks are product
and portal work. Directory identity is a [manual observation](#manual-directory-observation).
Later GitHub Release provenance is `Publish Release` plus `Post-release Evidence`.
When a published plugin version changes, `Publish Release` creates its own
**Release OpenAI Plugin** issue with a profile-specific public checklist.
Complete each applicable issue manually after the exact-tag evidence run;
existing open or closed issues are left unchanged. Update the two existing
listings independently, using the matching direct release asset:

| Profile     | Asset                    | Existing listing                                                                                         |
| ----------- | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| Skills only | `openai-skills-only.zip` | [stark-ai-developer](https://chatgpt.com/plugins/plugins_6a85d98a7bc48191879aedd91610271e)               |
| Remote MCP  | `openai-tools.zip`       | [stark-ai-developer-tools](https://chatgpt.com/plugins/plugin_asdk_app_6ad281cbc9a481919d8d5e123985ddc8) |

The releases share canonical skill contents but retain separate identities,
versions, portal uploads, scans and reviews. The remote profile keeps its
existing MCP origin. Do not create a third listing or upload either ZIP to the
other listing. A GitHub release is not evidence of OpenAI approval or publication.

If that issue is missing after a successful publication, first inspect the
read-only plan from trusted current code and the exact release commit:

```bash
pnpm run release:openai-issue -- plan --repository <owner/repo> --tag <vX.Y.Z> --release-sha <sha> --profile <existing-skills-only|new-remote>
```

Only when no `Publish Release` run or other retry is active, repeat the handoff
with the same arguments and `apply`. The command checks all open and closed
issue pages again before it writes, so a retry after a lost response preserves
the existing issue.

### Before a listing update

- Re-read the official plugin documents listed in the plugin spec Appendix C.
- Confirm legal publisher name, support contact, privacy controller, terms
  jurisdiction, security-report address, and domain ownership.
- Submit listing updates from the maintainer's authorized publishing
  organization with Apps Management: Write. Keep its account identifier and
  authenticated portal URL outside the repository and generated issue.
- Review new validation warnings before publishing.

### After Publish Release or Post-release Evidence

1. Download the pre-publication and post-release receipt artifacts.
   A recovery run against an already-published release intentionally creates no
   new pre-publication receipt; dispatch `Post-release Evidence` after the
   repair and use that new post-release receipt.
2. Search for **stark AI Developer** in the public Plugins Directory and check
   name, developer, copy, category, capabilities, assets, prompts, and legal links.
3. Verify public CLI install with the commands in Release Artifacts above.
4. On a clean eligible account (no prior plugin, publisher privileges, or local
   marketplace), complete ChatGPT web/desktop add, enable, invoke allowed
   bundled skills, disable, and remove. Do not store session cookies. For
   `v0.19.1`, record `update` as `not_applicable` with reason
   `first_public_version`. Later public releases record an observed update.
5. Copy
   [`skill-evals/stark-ai-developer/evidence/manual-client-lifecycle-receipt.template.json`](../skill-evals/stark-ai-developer/evidence/manual-client-lifecycle-receipt.template.json)
   to a local release-specific file, fill operation status and a short reason,
   and validate with
   `pnpm run validate:post-release-receipt -- --file <receipt.json>`. Do not copy
   cookies, session identifiers, prompts, transcripts, private endpoints, or
   personal account details into the receipt.

### After GitHub Pages deploy

Open the published Pages URL and confirm plugin, privacy, terms, support, and
security routes return HTTP 200.

### Before opening a production portal submission

1. Review `plugins/stark-ai-developer.source.json` membership, order, identity,
   declared plugin version, Node `24.18.0`, Bun `1.4.0`, pnpm `11.24.0`, and `zip-store-v1`.
2. Review the listing source and the packaged `.codex-plugin/plugin.json`.
3. Inspect all canonical `agents/openai.yaml` files and their byte-identical
   generated copies.
4. Run focused and aggregate validation, inspect the ZIP listing, and confirm
   two-build checksum equality.
5. Install from the repository marketplace on a clean clone and test direct and
   implicit invocation on each supported surface.
6. Test standalone skills in the Codex IDE extension.
7. Open every public URL and confirm the public developer name, prompts, tests,
   and release notes. Verify account-level identity privately in the portal.
8. Verify `.agents/plugins/marketplace.json` still points to
   `./plugins/stark-ai-developer` after OpenAI-adapter tests.

### OpenAI portal submission

1. Open the existing plugin in the OpenAI Platform submission portal under the
   selected publishing organization; repeat this procedure for each profile.
2. Preserve its existing **Skills only** or **With MCP** identity and settings.
3. Verify the public listing and developer identity.
4. Upload its exact matching direct ZIP from the verified GitHub Release.
5. Verify all packaged skill icons. If the portal ignores package metadata,
   restore the reviewed `radar`, `chat`, `bolt`, `hierarchy`, `search`, `pen`,
   `code`, and `chart` glyphs.
6. Verify the imported light and dark Plugin Info logos against the canonical
   image sources.
7. Follow the [Composer icon handoff](listing/openai/stark-ai-developer-first-publication.md#composer-icon-handoff)
   to verify the packaged `composerIcon` and `composerIconDark` PNGs. Use the
   documented fallback only for older archives or incomplete portal imports.
8. Review automated scans and every portal warning, including
   `manifest_normalized` if shown.
9. Add no more than three realistic starter prompts.
10. For initial remote MCP review, provide exactly five positive and three
    negative cases, a reviewer-accessible video, and credentials only if needed.
    Skills-only plugins do not need MCP review cases or a demo. Follow the
    [review metadata handoff](listing/openai/mcp-review-prefill.md) for package
    imports and secure reviewer access. Verify the video remains representative.
11. Add release notes and complete policy attestations only after listing,
    skills, prompts, tests, and privacy claims are confirmed.
12. Submit for review. Treat non-blocking `skill_metadata_ignored` warnings as
    expected when `SKILL.md` carries `metadata:`.
13. Track requested changes as release-blocking issues; update source artifacts
    first, regenerate, retest, and resubmit.
14. Keep the current version published during review. After approval, explicitly
    publish the replacement from the portal; do not unpublish the old version first.
15. Verify light/dark rendering after propagation and confirm the listing appears
    in the universal Plugins Directory shared by
    ChatGPT and Codex. There is no separate Codex public directory URL.

### MCP updates after publication

Official guidance checked 2026-11-07:
[submission](https://developers.openai.com/plugins/deploy/submission),
[published MCP metadata versions](https://developers.openai.com/plugins/deploy/app-review#how-published-mcp-metadata-versions-work),
and [plugin guidelines](https://developers.openai.com/plugins/plugin-guidelines).
This date records verification, not when OpenAI introduced each behavior.

Package review and continuous tool review are separate. A scan stores the draft's
MCP metadata for initial review. After publication OpenAI scans the live server
daily; **MCPs → Issues → Rescan** requests an earlier scan when available.
Inspect **Live definition**, **Held update**, and **Issues found** per tool.
A tool passing its checks does not approve an unrelated package version.

| Change                                                                                                                        | Action and user-visible result                                                                                                 |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| New tool                                                                                                                      | Deploy, then wait for its automated checks; unavailable until it passes.                                                       |
| Changed tool description, schema, annotation, security scheme, `_meta`, UI resource reference or linked resource metadata/CSP | Deploy and inspect the scan. The previous definition remains live until the update passes; passing tools update independently. |
| Deleted tool                                                                                                                  | Removed from the published list when a scan detects its deletion, without waiting for automated checks.                        |
| Shared MCP server `instructions`                                                                                              | Deploy; reviewed with affected tools and held if the required checks or instruction findings prevent approval.                 |
| Compatible content at the same published UI resource URI                                                                      | Deploy; no new version or scan required. Cached UI content may persist for up to one hour.                                     |
| Compatible server-only fix, live results, result `_meta` or business data                                                     | Deploy; calls use the live implementation without a package release.                                                           |
| Listing information, packaged images or bundled skills                                                                        | Upload a complete new ZIP to the existing listing, complete review and explicitly publish the approved replacement.            |

Continuous review preserves metadata, not an old server implementation. Keep
published input schemas and UI resource URIs working while changes are held.
If a deployment breaks the live contract, restore a compatible server rather
than waiting for review. An incomplete automated check is not approval. Server
deployment remains a separately authorized operation.

Expose each callable operation as its own tool; do not hide extra operations
behind discovery plus a generic executor. Verify that every tool advertises
explicit boolean `readOnlyHint`, `destructiveHint` and `openWorldHint` values
matching its actual behavior. This service exposes only
`validate_skill_metadata` and `validate_plugin_manifest`; the existing MCP
transport tests verify both tools and all three annotations. Annotation
justifications are no longer required by the plugin guidelines; the app-review
page retains older justification wording. Do not use prose to override an
incorrect server annotation: fix the advertised value and rescan. Follow any
current portal requests for clarification without inventing a package field.

Fix valid findings on the server and rescan. Appeal only when the finding is
incorrect: an appeal covers the scan's held tool changes together and pauses
automatic updates. Withdraw the appeal before deploying fixes and rescanning.
It does not cover package changes, authentication or shared server instructions.

Preserve the existing MCP URL for normal releases. The submission guide says
URL changes are unsupported in the current update flow and require support;
app-review describes a new-version route for path-only changes, while a changed
origin (`scheme`, `hostname` or `port`) requires a new plugin. These statements
are unresolved provider guidance, not permission to migrate a listing. Confirm
the supported route with OpenAI before an authorized URL change. Adding MCP to
an existing skills-only plugin remains unsupported; maintain the two existing
identities required by ADR-0076.

## Release Update Process

1. Update public or incubator skills.
2. Run `pnpm run smoke:fingerprint` and record the initial candidate digest before any broader local gate.
3. Run `pnpm run validate`.
4. Run `pnpm run format:check` and `pnpm run lint`.
5. Run `pnpm dlx skills@1.5.23 add ./skills --list` locally.
6. Run `pnpm run smoke:install` and require its emitted digest to match the initial fingerprint.
7. Run `pnpm run smoke:fingerprint` again after the last local gate and require the digest to remain unchanged.
8. For public catalog changes, bump changed skill/plugin versions in the feature
   PR; do not change root release files there.
9. Add an ADR only if a decision changed.
10. Confirm the release-intent PR gate passed.
11. Merge changes through a PR.
12. Let Release Please create the draft root release PR and merge it after review.
13. Inspect automatic Publish readiness; optionally dispatch `dry_run: true` again.
14. Approve the waiting `release` environment deployment.
15. Wait for the read-only `release-completion` job and inspect its linked
    Post-release Evidence receipt. If Evidence needs a repeat, dispatch it with
    the exact tag and rerun only the failed completion job.
16. Complete [Operator follow-up](#operator-follow-up), including the manual OpenAI handoff.
