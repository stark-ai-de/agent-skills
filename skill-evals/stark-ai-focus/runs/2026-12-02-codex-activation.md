# Codex local skill activation

Codex CLI 0.172.0 with GPT-6.2-sol (low effort) ran three independent ephemeral, read-only conversations in a disposable Git project. The project contained the canonical candidate under `.agents/skills/focus-mode/`. User configuration was excluded. The test did not mount a persistent profile or register a hook.

| Conversation             | Input                                                                                                           | Observed reply                                                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Available, no invocation | Return the exact JSON object `{"ok":true}`.                                                                     | Returned exactly that object.                                                                                                                  |
| Explicit activation      | Invoke `$focus-mode`, enable adaptive responses for this chat and ask for the HTTP precondition failure status. | Read the skill, returned 412 Precondition Failed and stated current-chat activation.                                                           |
| Fresh status             | Invoke `$focus-mode status` without enabling any setting.                                                       | Read the skill, reported no visible activation or Bionic enable request and distinguished Ponytail's default off from unknown effective state. |

These observations qualify project-local discovery and the three reply behaviors for this CLI version. Resume, compaction, durable setup, delegation, ChatGPT installation and native Reader rendering need their own evidence.
