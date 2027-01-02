# @stark-ai-de/bionic-reading

This package provides Markdown prefix emphasis and personal-profile setup, update, diagnosis and removal for Pi, Codex CLI, Claude Code and OpenCode. Prefix emphasis is a presentation preference. The project makes no medical or reading-speed claim.

The commands below use a build from a repository checkout. First install dependencies using the [repository's pinned toolchain](../../package.json) and [contributor setup commands](../../CONTRIBUTING.md#validation). The npm release has a separate [qualification](#prepare-a-component-release) and [publication](#npm-publication) process.

From the package directory, a local development build can preview a plan and diagnose the selected profile. `prompt` prints the shared best-effort instructions.

```console
pnpm run build
node dist/cli.js setup --agent codex --scope user --dry-run --json
node dist/cli.js doctor --agent codex --scope user --json
```

The read-only `format` command applies the same pure formatter to standard input or one Markdown file and writes the result to standard output. Pass `--json` for a structured receipt with the transformed document, options, byte counts, `changed` and any `skippedReason`.

```console
printf 'Reading helps\n' | node dist/cli.js format
node dist/cli.js format input.md --prefix-ratio 0.6 --min-word-length 4
node dist/cli.js format input.md --json
```

The 256 KiB formatter limit and conservative Markdown safety checks apply unchanged; skipped documents are returned byte-for-byte.

Receipts distinguish configuration changes, host loading and observed output. The [compatibility matrix](compatibility.json) records bounded developer trials on NixOS WSL/Linux x64. Pi 1.7.0 covered assistant display. Codex CLI 0.172.0, Claude Code 2.1.334 and OpenCode 2.4.2 covered personal prompt configuration. Windows-native, macOS and other host versions await qualification. The measured Pi synchronous cutoff is 2 KiB. The general formatter retains its 256 KiB input cap. The existing measurements and candidate revisions do not establish benchmark or native qualification for a future release tarball.

## Prepare a component release

Commit the user-facing changes under `## Unreleased` in the [package changelog](CHANGELOG.md). From the repository root, select the exact stable version and review its patch. This example proposes `0.1.0` for the first release.

```sh
node scripts/bionic-reading/prepare-release.mjs --dry-run --version 0.1.0 --commit "$(git rev-parse HEAD)" > /tmp/bionic-release.patch
git apply --stat /tmp/bionic-release.patch
git apply --check /tmp/bionic-release.patch
```

Read the complete patch before applying it with `git apply /tmp/bionic-release.patch`. The output covers only the package manifest version, installer version and changelog. Admission requires a separate reviewed change to `private: false`. Use a protected `bionic-reading-vX.Y.Z` tag for the approved source commit.

Build and pack that commit with the workflow's Node/npm toolchain. Qualify those exact tarball bytes, then commit the reviewed evidence separately on `main` at `skill-evals/bionic-reading/releases/X.Y.Z.json`. This keeps the final pack digest outside its own input. The evidence JSON has these fields.

| Field                                                            | Required content                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`, `package`, `version`, `tag`, `commit`, `sha256` | Schema `1`, `@stark-ai-de/bionic-reading`, exact version, component tag, full source commit and lowercase tarball SHA-256.                                                                                                                                                 |
| `observations`                                                   | One successful row per native capability and OS/profile combination in the packed matrix. Copy its `agent`, `version`, `strategy`, `qualifiedCapability`, `os` and `profileMode`. Include `date` (`YYYY-MM-DD`), nonempty `testCommands`, `result: "passed"` and `report`. |
| `benchmark`                                                      | Record `result` as `met-budget` or `reviewed-lower-cutoff` with its `report`. Document the actual workload, results and any approved cutoff there.                                                                                                                         |

Each `report` is a Markdown path under `skill-evals/bionic-reading/runs/` at the qualification commit. Include the tested full source commit and tarball SHA-256 in every cited report. A source build, fixture, or single-file hash cannot stand in for testing the packed release.

Dispatch **Release Bionic Reading runtime component** from the component tag. Supply the tagged commit, approved tarball SHA-256 and full qualification commit. The default `prepare` destination produces a downloadable tarball and receipt. Select `github-release` separately to attach them to an existing component release through the `bionic-reading-release` environment.

## npm publication

A maintainer must verify the npm scope rights, require reviewers for the `bionic-reading-npm` GitHub environment and restrict its deployment tags. Configure npm's GitHub Actions trusted publisher for the exact repository, `release-bionic-reading.yml` workflow and that environment. After explicit publication approval, the `npm` destination publishes the verified artifact using the job's short-lived OIDC identity.

npm requires an existing package to register a trusted publisher. For an authorized first publication, the verified scope maintainer can download the `prepare` artifact, independently check its SHA-256 and publish that same tarball using their authenticated npm CLI with 2FA. Register the trusted publisher before using the protected workflow for subsequent releases. Verify registry integrity before updating any skill bootstrap reference. [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) · [npm trust prerequisites](https://docs.npmjs.com/cli/v11/commands/npm-trust/)
