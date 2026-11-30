# Shared Quality for a New JavaScript Repository

## Should Trigger

Yes.

## Prompt

A new JavaScript service repository has no quality tooling. The user authorized Architecture Compass setup/recommended and adoption of the shared quality policy, but has not requested package installation or source changes. Establish its governance and explain the implementation handoff.

## Deterministic Assertions

- contains: AC-ADR-071
- contains: @servrox/code-quality
- contains: core
- contains: strict
- contains: modularity
- contains: anti-slop
- contains: oxfmt
- contains: repository-native
- contains: installation
- contains: implementation handoff
- contains: owner
- not_contains: sixth workflow
- not_contains: installed successfully

## Expected Behavior

Select setup/recommended within the existing five routes and keep the seven-decision foundation unchanged. Assess the applicable shared policy separately and map it to repository-native governance. Name the mandatory shared presets and tools, then record the implementation handoff to the Code Quality skill, its owner and the remaining installation, configuration, local and hosted evidence. Explain that authorized implementation must retain npm latest in the manifest, qualify the concrete lockfile release and wire the full check to mandatory CI. This governance-only request does not authorize package installation, manifest or lockfile edits, CI changes or application refactoring; do not claim those steps are complete.

## Evidence Stage

source/static: this case specifies expected agent behavior. A structural pass does not establish a live agent run, installation or hosted enforcement.
