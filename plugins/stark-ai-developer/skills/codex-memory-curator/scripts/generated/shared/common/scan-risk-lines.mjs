const riskRules = [
  {
    category: "sensitive",
    pattern:
      /\b(?:token|secret|password|passwd|api[_-]?key|private key|credential|client[_-]?secret|access[_-]?token|refresh[_-]?token|bearer)\b/u,
  },
  {
    category: "absolute-language",
    pattern: /\b(?:always|never|must|required|forbidden)\b/u,
    claude: /\b(?:always|never|must|required|forbidden|block|enforce)\b/u,
  },
  {
    category: "temporary",
    pattern: /\b(?:branch|temporary|one-off|todo|debug|old branch|migration branch|workaround)\b/u,
    codex: /\b(?:branch|temporary|one-off|todo|debug|old branch|migration branch)\b/u,
  },
  {
    category: "repo-specific",
    pattern:
      /\b(?:apps[\\/]|packages[\\/]|pnpm|npm run|yarn|bun|turbo|workspace|repo|repository|pr #|issue #)\b/u,
  },
  {
    category: "local-environment",
    pattern: /\b(?:localhost|127\.0\.0\.1|\/home\/|\/users\/|[a-z]:\\|wsl|\.env)\b/u,
  },
  {
    category: "config",
    claude:
      /\b(?:settings\.json|automemoryenabled|automemorydirectory|claudemdexcludes|permissions|sandbox|hooks)\b/u,
    codex:
      /\b(?:config\.toml|\[features\]|\[memories\]|use_memories|generate_memories|disable_on_external_context|min_rate_limit_remaining_percent)\b/u,
    cursor: /\b(?:settings\.json|mcp\.json|cli-config\.json|\.cursor|\.vscode|cursor-agent)\b/u,
  },
];

export const categoriesFor = function categoriesFor(line, profile) {
  // Match the original ASCII-only case-insensitive rules on every host.
  const asciiLine = line.replaceAll(/\P{ASCII}/gu, "\uFFFD").toLowerCase();

  return riskRules.flatMap((rule) =>
    (rule[profile] ?? rule.pattern).test(asciiLine) ? [rule.category] : [],
  );
};
