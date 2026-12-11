# Hindsight Project Memory evaluation

The [public skill](../../skills/engineering-workflows/hindsight-project-memory/SKILL.md)
was selected by the maintainer under ADR-0065 as a standalone Linux/WSL release.
The accepted scope includes setup, doctor, enable, use, and optional compact
session intake for Codex CLI and pi. This admission decision is separate from
observed native behavior.

## Owning checks

```bash
python3 -B -m unittest discover -s skill-evals/hindsight-project-memory -p 'test_*.py'
node --test skill-evals/hindsight-project-memory/pi-session-checkpoint.test.mjs
pnpm run validate
pnpm run smoke:install
```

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
