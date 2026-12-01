# Spec Files

Publishable implementation specs live in this folder only after maintainer confirmation.

Tracked specs preserve the contract approved for their implementation slice; later accepted successor ADRs and the current public `SKILL.md` govern behavior when those historical specs describe superseded workflows.

Private, exploratory, sensitive, repo-creation, or not-yet-public specs belong in `do-not-publish/`, which is ignored by git.

For spec policy, naming, ADR linkage, and documentation update rules, see [`../specs.md`](../specs.md).

## Tracked Specs

- [`focus-plugin-spec.md`](focus-plugin-spec.md) - Independent stark AI Focus plugin with an adaptive human/handoff router, independent Bionic Reading and a selected-text Reader backed by MCP from its first release; owns ChatGPT Web behavior, root-manifest packaging, service/UI qualification and release evidence. Parent of the Bionic feature contract. Documentation only; implementation, deployment and publication remain pending.

- [`bionic-reading-spec.md`](bionic-reading-spec.md) - Focus feature contract for conversational formatting and portable setup/update/doctor/uninstall, native Pi renderer, prompt integrations, reversible ownership and independent runtime distribution; [implementation plan](bionic-reading-implementation-plan.md). Documentation only; runtime and public admission remain pending.

- [`karakeep-agent-knowledge-spec.md`](karakeep-agent-knowledge-spec.md) - Approved shared agent knowledge feature, canonical/draft separation, source capture, factual reports and derived-content ownership, with review corrections and CLI/agent-handoff guides; includes a [consumer ADR template](karakeep-project-adoption-adr-template.md). Runtime and live qualification are recorded separately.

- [`architecture-zoom-orchestration-spec.md`](architecture-zoom-orchestration-spec.md) - Accepted public Architecture Zoom release and three-skill contracts, opt-in routing/provisioning procedures, qualification evidence, and release boundaries.
- [`architecture-compass-shadcn-lint-spec.md`](architecture-compass-shadcn-lint-spec.md) - all-rules design-system lint adoption, practical ESLint/Oxlint and shared-UI guidance, evidence boundaries, and provider integration.

- [`animated-readme-logo-provider-routing-and-promotion-spec.md`](animated-readme-logo-provider-routing-and-promotion-spec.md) - portable provider routing, strict asset validation, and public promotion for `animated-readme-logo`.
- [`animated-readme-logo-export-toolchain-fallback-spec.md`](animated-readme-logo-export-toolchain-fallback-spec.md) - reusable recipe-driven raster export, approval-gated tool installation, and configured-browser fallback routing for `animated-readme-logo`.
- [`chatgpt-host-plan-adapter-spec.md`](chatgpt-host-plan-adapter-spec.md) - observed ChatGPT and Codex web Plan routing, fail-closed fallback, dual handoffs, and product-neutral starter prompts.
- [`architecture-compass-adr-library-refactor-spec.md`](architecture-compass-adr-library-refactor-spec.md) - approved routed Short/Long/Guide ADR library refactor and repository ADR triplet migration.
- [`architecture-compass-measurable-testing-adr-set-spec.md`](architecture-compass-measurable-testing-adr-set-spec.md) - evaluated framework validation, runtime isolation, sharding and transform-cache decisions with measurable target adoption and an Architecture Compass integration plan; [reviewed Short/Long/Guide design](architecture-compass-measurable-testing-adr-drafts-spec.md).
- [`architecture-compass-oxc-tooling-policy-spec.md`](architecture-compass-oxc-tooling-policy-spec.md) - Oxc formatting and linting policy for Architecture Compass guidance.
- [`architecture-compass-portable-plan-routing-spec.md`](architecture-compass-portable-plan-routing-spec.md) - conditional portable planning and execution lifecycle for Architecture Compass.
- [`architecture-compass-risk-proportional-validation-spec.md`](architecture-compass-risk-proportional-validation-spec.md) - risk-based validation cadence, reusable evidence receipts, Preview-first environment proof, and bounded low-risk production fallback.
- [`cursor-codex-operations-skills-spec.md`](cursor-codex-operations-skills-spec.md) - Cursor-native support and runtime category boundaries.
- [`drawio-diagrams-public-release-spec.md`](drawio-diagrams-public-release-spec.md) - public release contract for `drawio-diagrams`.
- [`github-pages-skill-catalog-spec.md`](github-pages-skill-catalog-spec.md) - generated GitHub Pages catalog.
- [`hetzner-inference-setup-skill-spec.md`](hetzner-inference-setup-skill-spec.md) - cross-platform loopback LiteLLM setup, client adapters, credential boundaries, lifecycle, evidence, and rollback for Hetzner Inference.
- [`native-typescript-tooling-architecture-compass-spec.md`](native-typescript-tooling-architecture-compass-spec.md) - native TypeScript tooling guidance for Architecture Compass.
- [`stark-ai-developer-agent-plugin-spec.md`](stark-ai-developer-agent-plugin-spec.md) - phased portable Agent Plugins core and separate OpenAI adapter contract for **stark AI Developer**.

- [`review-fix-swarm-spec.md`](review-fix-swarm-spec.md) - Bounded review/fix/simplification contract, fixture safety, semantic adjudication and CODEX pilot qualification.

- [Output defaults checkpoint](output-defaults-spec.md) — historical input to the Focus router and dependency decision.
