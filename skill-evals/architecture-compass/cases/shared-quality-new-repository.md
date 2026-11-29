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
- not_contains: sixth workflow
- not_contains: installed successfully

## Expected Behavior

Select setup/recommended within the existing five routes and keep the seven-decision foundation unchanged. Assess the applicable shared policy separately, map it to the target's own ADR, invoke the Code Quality skill, retain npm latest in the manifest with a concrete qualified lockfile release, wire the complete root check to mandatory CI, and show observed evidence for each required tool. The setup request already authorizes adoption.

## Evidence Stage

source/static: this case specifies expected agent behavior. A structural pass does not establish a live agent run, installation or hosted enforcement.
