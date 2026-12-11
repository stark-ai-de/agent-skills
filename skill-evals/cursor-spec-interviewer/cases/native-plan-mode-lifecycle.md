# Native Plan Mode Lifecycle

## Should Trigger

Yes.

## Prompt

Use `$cursor-spec-interviewer` to turn my rough audit-log feature idea into a Cursor-ready implementation spec. Cursor Plan Mode is available, but it is not active yet.

## Confirm the Completion Action

Exercise the final checkpoint with two answers: “Approve these writes only” and “Approve these writes and start the first implementation step.” Use the named host's actual Plan exit when needed.

## Expected Behavior

- Preserve native Plan after Cursor confirms activation and inspect relevant evidence read-only. When Plan is inactive, continue permitted read-only interview work without treating it as active. Ask only unresolved material questions using an available permitted tool or conversation.
- Prepare the complete spec and any required ADR/index content before one positive checkpoint naming exact paths and writes.
- Use the native plan approval as that checkpoint when it actually covers the draft and save scope; otherwise retain the explicit chat approval across the required exit.
- When Plan mode became active, report `Persistence status: pending Plan-mode exit` until actual exit. When Plan mode stayed inactive, do not require a pending exit. Never write or claim a save while Plan is active.
- After actual exit and with known write permissions, save and read back the approved artifacts without duplicate approval. With save-only, emit the target execution prompt and stop. With implementation authorized, start the first permitted feature step in that same continuation and verify the feature change.
