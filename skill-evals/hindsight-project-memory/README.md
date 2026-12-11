# Hindsight Project Memory evaluation

The [public skill](../../skills/engineering-workflows/hindsight-project-memory/SKILL.md)
was selected by the maintainer under ADR-0065 as a standalone Linux/WSL release.
The accepted scope includes setup, doctor, enable, use, and optional compact
session intake for Codex CLI and pi. This admission decision is separate from
observed native behavior.

## Owning checks

```bash
python3 -B -m unittest discover -s skill-evals/hindsight-project-memory -p 'test_*.py'
bun --bun test skill-evals/hindsight-project-memory/*.test.mjs
pnpm run validate:skills
pnpm run quality:check
```

The Pi suite covers lifecycle resets, empty selected roots, opt-out and local
failure handling. Its integration fixtures invoke the real Python hook and
reader using a temporary Git repository, private synthetic workspace policy,
activation record and Pi transcript. They check private metadata-only queue
records, repeated checkpoints, selected-branch outcomes, reload after abort and
rejected scopes. A production-path fixture runs `weekly.run` and `worker.ingest`
with only activation qualification, container dispatch and HTTP mocked. It
verifies delayed selected-leaf persistence, the latest complete prefix, checkpoint
filtering and queue removal after synchronous retain/readback. The separate
queued-byte assertion checks the reader utility's explicit-size option; production
intake uses the latest complete prefix. No live client, Docker service or model is involved.

Python regressions cover recorded aborts after queue consumption, branch
reselection, later completed turns, successful siblings and legacy checkpoint
metadata. Invalid or incomplete abort evidence remains pending.

The hosted gate uses the repository's Bun runtime. The same 13 tests also passed
under Node 24.18.0; use `node --test skill-evals/hindsight-project-memory/*.test.mjs` for
that separate compatibility check. Both are local helper evidence, not native Pi
or Hindsight-service qualification.

Hosted Validate is the integrated PR gate. Public release preparation additionally
requires the local `pnpm run validate` aggregate and `pnpm run smoke:install`,
plus the admission and native evidence for the actual public payload.

## Native acceptance

Use the installed payload in isolated profiles, a disposable Docker instance and
synthetic repositories. Record the candidate revision or payload fingerprint,
image digest, exact client and provider versions and observed results. Keep
session paths, transcripts, model credentials and private policy files local.

- Fresh service and fresh Codex and pi discovery. Exercise a bank-bound client
  read and read back a successful synthetic synchronous retain in each.
- Exercise a real Codex Stop/SessionEnd and pi settled/shutdown event. Verify the
  queue entry, worker result and source-backed memory readback for each.
- Check excluded repositories, separate bank visibility, disabled intake,
  raw-document storage settings and observed embedding dimensions.
- Report each unavailable scenario as unverified. Keep release publication
  evidence separate from the local candidate and hosted PR checks.
