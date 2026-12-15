# Productivity

Install either skill independently or use both through stark AI Focus.

```bash
npx skills@latest add stark-ai-de/agent-skills --skill bionic-reading
npx skills@latest add stark-ai-de/agent-skills --skill focus-mode
```

Focus profiles work without a service connection. Reading a selected passage with Reader requires the stark AI Focus connection. Local Bionic Reading configuration requires a separately qualified runtime. The [manual prompt](bionic-reading/assets/fallback-prompt.md) works offline. See the [standalone admission record](../../skill-evals/stark-ai-focus/public-admission.md) for what was verified.

Third-party helper skills live outside the public catalog under `.agents/skills/`.

| Skill                                       | Description                                                                                                                                                                                                                                                         |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`bionic-reading`](bionic-reading/SKILL.md) | Enable, update, diagnose, or remove Bionic Reading prefix emphasis. Use when the user requests this reading preference for a supported coding agent or the current ChatGPT conversation through stark AI Focus.                                                     |
| [`focus-mode`](focus-mode/SKILL.md)         | Apply an active Focus preference to ordinary requests in scope. Use when the user explicitly sets a personal Focus default, requests adaptive replies or Focus controls, selects a Ponytail coding strategy, or asks to read or format a passage with Focus Reader. |
