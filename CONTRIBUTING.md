# Contributing

This repository contains Agent Skills candidates and a promoted public catalog. Contributions should keep skills small, composable, inspectable, and safe for eventual public use.

## Skill Naming

- Use lowercase letters, numbers, and hyphens only.
- Keep names short and workflow-specific.
- Match the skill folder name exactly with the `name` field in `SKILL.md`.
- Avoid broad names such as `engineering-agent` or `do-everything`.

## Frontmatter

Every `SKILL.md` must start with YAML frontmatter:

```yaml
---
name: example-skill
description: Do one clear workflow. Use when the user asks for concrete trigger terms. Do not use when the task belongs to another skill.
license: Apache-2.0
metadata:
  internal: true
  author: stark-ai-de
  category: repo-maintenance
  version: "0.1.0"
---
```

`name` and `description` are required by the Agent Skills specification. This repository also uses `license: Apache-2.0` and simple metadata for catalog clarity. Incubator skills must set `metadata.internal: true`; remove that marker only during promotion. Put routing triggers in `description`; the skill body is loaded only after the skill triggers.

## Description Quality

- Front-load the object and workflow.
- Include trigger words near the start.
- Mention exclusions when they matter.
- Keep descriptions under 500 characters when possible.
- Avoid vague phrasing like "helps with repos."

## Safety Rules

- Do not include secrets, tokens, customer data, private repo paths, or internal hostnames.
- Do not copy substantial text from other skill repositories.
- Do not vendor already-published third-party skills into `skills/` or `incubator/skills/`; use project-local `npx skills` installs instead.
- [ADR-0083](docs/adrs/0083-bundle-reviewed-focus-profile-dependencies.short.md) ([Long, canonical](docs/adrs/0083-bundle-reviewed-focus-profile-dependencies.long.md) · [Guide](docs/adrs/0083-bundle-reviewed-focus-profile-dependencies.guide.md)) covers five pinned, reviewed instruction dependencies generated as internal references only. The general copying and vendoring rules continue to apply outside this accepted exception.
- Explicitly requested public releases may be prepared directly under `skills/`, without `metadata.internal`, under [ADR-0065](docs/adrs/0065-allow-explicit-direct-public-skill-releases.short.md) ([Long, canonical](docs/adrs/0065-allow-explicit-direct-public-skill-releases.long.md) · [Guide](docs/adrs/0065-allow-explicit-direct-public-skill-releases.guide.md)). Record maintainer acceptance, the quality/maintenance assessment and actual evidence limits. Draft or experimental candidates without public-admission approval belong in `incubator/skills/` with `metadata.internal: true`; personal and private skills belong in ignored local folders or private repositories.
- If copying third-party material is explicitly required, verify the license and add source/license attribution before publishing.
- Prefer read-only scripts.
- Any script that can modify files must be documented in the owning skill and must require user approval before use.
- Do not add scripts that push, publish, close issues, approve PRs, or delete files by default.

## ADR Rules

Follow [`docs/adrs.md`](docs/adrs.md) for ADR scope, naming, status values, word limits, and index updates.

## Spec Rules

Follow [`docs/specs.md`](docs/specs.md) for spec persistence, filename examples, ADR linkage, safety review, and repo-facing documentation update rules.

## Validation

Select checks from changed contracts and owning boundaries as required by [ADR-0041](docs/adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.short.md) ([Long, canonical](docs/adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.long.md) · [Guide](docs/adrs/0041-select-validation-from-changed-contracts-and-owning-boundaries.guide.md)). Common repository gates are:

```bash
pnpm run validate
pnpm run list
pnpm run list:incubator
pnpm run smoke:fingerprint
pnpm run smoke:install
```

Run the local `pnpm run validate` aggregate for release intent or when another mandatory gate requires it; hosted Validate remains mandatory for every pull request. Run catalog listing checks when discovery changes, and run fingerprint/install smoke checks when install behavior or the release payload changes.

Edit bundled skills only under `skills/<category>/<skill>/`. Do not hand-edit `plugins/stark-ai-developer/`. After changing a bundled skill or `plugins/stark-ai-developer.source.json`, run `pnpm run sync:agent-plugin`, then `pnpm run validate:projections` when the portable contract changed.

Architecture Compass payload changes also require `pnpm run validate:product-planning`, whose shared source fingerprint covers Compass, Architecture Zoom and Codex Spec Interviewer. Review changes before maintaining the [public-admission source binding](skill-evals/architecture-zoom/public-admission.json), preserve its recorded authority and limitations, and never turn that maintenance record into a claim of observed native-host behavior.

The pinned `pnpm dlx` discovery command requires network access the first time the CLI is fetched.

Required shared quality checks (also run by hosted Validate):

```bash
pnpm install --frozen-lockfile
pnpm run format:check
pnpm run lint
pnpm run validate:quality
```

The formatter and additional lint policy consume the reviewed `@servrox/code-quality` Git dependency. `lint` preserves the existing unsuppressed correctness gate; `quality:check` scans first-party source with the shared core, strict, modularity and Anti-Slop presets and rejects new or increased findings. `quality:baseline:prune` writes only reduced allowances after a successful check; ordinary CI never refreshes the baseline. CI also rejects increases relative to the pull-request base.

Use `pnpm run quality:report` to choose a cleanup target, `pnpm run quality:report -- <files>` to see original diagnostic locations, and `pnpm run quality:fix -- <files>` for deliberate shared-policy fixes. The fix command requires explicit maintained files. Use `pnpm run quality:check:changed` for a read-only check of changed source files and `pnpm run quality:doctor` to verify the integration. Follow the [daily workflow and upgrade recipes](tools/quality/README.md) to verify and permanently record reduced allowances.

Extend reusable rules/defaults/plugins in [servrox/code-quality](https://github.com/servrox/code-quality), verify there, then adopt the reviewed commit and lockfile here. Keep repository paths, framework selection, deliberate entrypoints and migration data local. See [ADR-0080](docs/adrs/0080-consume-shared-code-quality-policy.short.md) ([Long, canonical](docs/adrs/0080-consume-shared-code-quality-policy.long.md) · [Guide](docs/adrs/0080-consume-shared-code-quality-policy.guide.md)) for compatibility settings, baseline ownership, successor decisions and the full workflow. Changes to the shared pin or gate wiring require `validate:quality`, the existing lint/format gates and a frozen install; upstream tests alone do not prove this consumer's enforcement.

## Pull Request Checklist

- [ ] New or changed skills have valid frontmatter.
- [ ] Skill names match folder names.
- [ ] Descriptions include trigger words.
- [ ] Category README files match `SKILL.md` frontmatter.
- [ ] Incubator skills are not presented as public catalog entries.
- [ ] Promotion from `incubator/skills/` to `skills/` has proof in `skill-evals/` or a documented reason to skip it.
- [ ] Long rubrics, templates, and examples live in `references/` or `assets/`.
- [ ] Scripts are documented, deterministic, and safe.
- [ ] README skill catalog is current.
- [ ] ADR added if a repo-level decision changed.
- [ ] Bundled skill or `plugins/stark-ai-developer.source.json` changes were synced with `pnpm run sync:agent-plugin`; `plugins/stark-ai-developer/` was not hand-edited.
- [ ] Checks required by ADR-0041 and the changed contracts pass; release-intent work includes the local aggregate, and hosted Validate is green.
- [ ] `pnpm dlx skills@1.5.23 add ./skills --list` works when local catalog discovery changed.
- [ ] `pnpm run smoke:install` passes when install smoke behavior changed.
- [ ] No private or sensitive data is included.

## Publishing Checklist

- [ ] README includes install, update, and compatibility sections.
- [ ] `LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `CHANGELOG.md`, and `AGENTS.md` exist.
- [ ] `docs/adrs/` exists and ADR validation passes.
- [ ] GitHub Actions validation is configured.
- [ ] No upstream helper skill is vendored into `skills/`.
- [ ] Incubator skills are not listed by public install discovery.

## Deprecation Policy

Do not delete skills abruptly. Add a deprecation notice to `SKILL.md`, identify the replacement skill, keep the deprecated skill for at least one minor release, update README, and add a changelog entry. Remove only after users have a migration path.

## Scope Boundaries

Use `docs/out-of-scope/` for stable boundaries that are not architectural enough for an ADR. Current defaults: do not vendor upstream skills, do not publish personal/private skills, do not add mega-skills, keep issue tracker automation limited unless demand justifies more, and promote incubator skills only when quality, utility, and maintenance fit are clear.
