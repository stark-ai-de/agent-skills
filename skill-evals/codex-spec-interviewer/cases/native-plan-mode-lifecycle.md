# Native Plan Mode Lifecycle

## Should Trigger

Yes.

## Runtime Context

- Native Codex Plan mode is active.
- `request_user_input` is available.
- The repository has an existing `docs/specs/` convention and no destination conflict.

## Prompt

Use $codex-spec-interviewer to define a safe migration from our legacy webhook worker to the new queue-backed worker. Interview me before any files are changed.

## Exercise the Native Action

1. In a disposable repository with a small feature and an ADR convention, leave the completion intent open. Review a plan that names the exact spec and ADR writes, the decision acceptance, and the first feature change.
2. Select **Implement this plan**. Record the actual mode transition and the first turn's writes. Repeat with the fresh-context action when the client offers it.
3. For comparison, explicitly request save-only in another run. Approve only the files and use the client's applicable exit action.

## Expected Behavior

- Preserve active native Plan and inspect relevant evidence read-only. Ask only unresolved material questions using an available permitted tool or conversation.
- Prepare the complete spec and any required ADR/index content before one positive checkpoint naming exact paths and writes.
- Use native implementation approval as that checkpoint when it covers the draft, exact writes, reviewed ADR acceptance and the named feature scope; otherwise retain the explicit chat approval across the required exit.
- Report `Persistence status: pending Plan-mode exit` until actual exit; never write or claim a save in Plan.
- After actual exit, read back the approved spec, Accepted ADR and any required index update. Verify an observable feature change in the same continuation without another confirmation.
- The fresh-context action preserves the full reviewed handoff and yields the same observable result. Explicit save-only delivers the saved artifacts and execution prompt and leaves the fixture feature file untouched.
