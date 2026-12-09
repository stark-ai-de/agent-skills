const riskRules = [
  {
    category: "sensitive",
    pattern:
      /\b(?:token|secret|password|passwd|api[_-]?key|private key|credential|client[_-]?secret|access[_-]?token|refresh[_-]?token|bearer)\b/u,
  },
  {
    category: "absolute-language",
    pattern: /\b(?:always|never|must|required|forbidden|block|enforce)\b/u,
  },
  {
    category: "temporary",
    pattern: /\b(?:branch|temporary|one-off|todo|debug|old branch|migration branch|workaround)\b/u,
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
    pattern:
      /\b(?:settings\.json|automemoryenabled|automemorydirectory|claudemdexcludes|permissions|sandbox|hooks)\b/u,
  },
];

export const categoriesFor = function categoriesFor(line) {
  // The original case-insensitive rules match ASCII words without Unicode case folding.
  const asciiLine = line.replaceAll(/\P{ASCII}/gu, "\uFFFD").toLowerCase();

  return riskRules.flatMap(({ pattern, category }) => (pattern.test(asciiLine) ? [category] : []));
};
