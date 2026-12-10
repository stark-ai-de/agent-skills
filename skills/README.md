# Public Catalog

This directory is the public install surface for promoted skills.

The maintainer may select direct public release under [ADR-0065](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.short.md) ([Long, canonical](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.long.md) · [Guide](../docs/adrs/0065-allow-explicit-direct-public-skill-releases.guide.md)). Draft candidates remain in [`../incubator/skills/`](../incubator/README.md); public-admission decisions, quality assessments and behavioral evidence live under [`../skill-evals/`](../skill-evals/README.md).

## Install a skill

Browse the [published catalog](https://stark-ai-de.github.io/agent-skills/) or list it with the skills CLI. Skills marked for a particular runtime keep their host requirements, even when the installer can copy them elsewhere.

```bash
npx skills@latest add stark-ai-de/agent-skills --list
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a codex
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a cursor
npx skills@latest add stark-ai-de/agent-skills --skill architecture-compass -a claude-code
npx skills@latest update
```

Choose the install command for your host. These installs are project-local. Add `-g` if you want to install into your user profile. `npx skills@latest update` updates installed skills managed by that CLI. Read the selected skill's `SKILL.md` for prerequisites and usage. Report install or catalog issues via [project support](https://stark-ai-de.github.io/agent-skills/support/) with the host version and a sanitized reproduction.

The [Developer and Focus plugins](../plugins/README.md) have separate installation and release paths.

## Categories

- [Codex operations](codex-operations/README.md)
- [Cursor operations](cursor-operations/README.md)
- [Claude operations](claude-operations/README.md)
- [Engineering workflows](engineering-workflows/README.md)
- [Skill maintenance](skill-maintenance/README.md)
