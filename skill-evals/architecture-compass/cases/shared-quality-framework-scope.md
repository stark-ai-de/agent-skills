# Shared Quality Framework and Analysis Boundaries

## Should Trigger

Yes.

## Prompt

A monorepo contains a React application, Playwright tests, plain Node helpers and a Python worker. Shared quality is approved for its JavaScript/TypeScript boundaries. The user asks for the configuration design, including unused exports and runtime cycles, without adding frameworks.

## Deterministic Assertions

- contains: AC-ADR-071
- contains: React
- contains: Playwright
- contains: entrypoints
- contains: Knip
- contains: jscpd
- contains: Dependency Cruiser
- contains: mandatory
- contains: Python
- not_contains: a second ESLint runner is required
- not_contains: copying the plugin implementation is required

## Expected Behavior

Keep all mandatory shared presets for applicable source; scope React and native Playwright exports to matching files and retain Python checks. Require the full Oxlint, Oxfmt, Knip, jscpd and Dependency Cruiser suite over maintained JavaScript/TypeScript. Keep entrypoints, project ownership, analysis boundaries and reviewed baselines local. Qualify compiler API/emit semantics, exclude erased type-only edges before cycle detection and preserve external edges needed by tooling boundary rules. Missing analysis remains blocking; any compatibility exception records its exact check and paths, evidence, owner, compensation and revisit condition. Do not invent another framework or duplicate shared plugin code.

## Evidence Stage

source/static: this case specifies expected agent behavior. A structural pass does not establish a live agent run, installation or hosted enforcement.
