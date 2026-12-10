# Public Catalog

This directory is the public install surface for promoted skills.

The maintainer may select direct public release under [ADR-0065](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.short.md) ([Long, canonical](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.long.md) · [Guide](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.guide.md)). Draft candidates remain in [`../incubator/skills/`](../incubator/README.md); public-admission decisions, quality assessments and behavioral evidence live under [`../skill-evals/`](../skill-evals/README.md).

## Install a skill

Browse the [published catalog](https://stark-ai-de.github.io/agent-skills/) or list it with the skills CLI. Skills marked for a particular runtime keep their host requirements, even when the installer can copy them elsewhere.

```bash
npx skills@latest add stark-ai-de/agent-skills --list
```

From your project directory, run **one** command for your host. Replace `architecture-compass` with the selected skill name.

| Host        | Install one skill                                                                            |
| ----------- | -------------------------------------------------------------------------------------------- |
| Codex       | `npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a codex`       |
| Cursor      | `npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a cursor`      |
| Claude Code | `npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a claude-code` |

These commands use the default project-local scope. Add `-g` for your user profile. Read the selected skill's `SKILL.md` for prerequisites and usage. To inspect the CLI's install records for Codex, run `npx skills@latest list -a codex`; add `-g` for global records and substitute your host for `codex`. This lists installed files; verify that your host discovers the skill separately.

Check for updates without reinstalling:

```bash
npx skills@latest check
```

To update CLI-managed skills, run `npx skills@latest update` separately and select the intended scope. It can update skills from other repositories too. See the [upstream CLI reference](https://github.com/vercel-labs/skills/blob/main/docs/commands.md) for targeting one skill or scope. Report install or catalog issues via [project support](https://stark-ai-de.github.io/agent-skills/support/) with the host version and a sanitized reproduction.

The [Developer plugin](../plugins/README.md#stark-ai-developer) and [stark AI Focus](https://stark-ai-de.github.io/agent-skills/plugins/stark-ai-focus/) have separate installation and release paths.

## Categories

- [Codex operations](codex-operations/README.md)
- [Cursor operations](cursor-operations/README.md)
- [Claude operations](claude-operations/README.md)
- [Engineering workflows](engineering-workflows/README.md)
- [Skill maintenance](skill-maintenance/README.md)
