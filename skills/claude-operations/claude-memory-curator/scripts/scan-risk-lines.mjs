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

const redact = function redact(line) {
  return line
    .replaceAll(/(?<scheme>https?:\/\/)[^/\s:@]+:[^/\s@]+@/giu, "$<scheme>[REDACTED]@")
    .replaceAll(
      /\b(?<key>api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)\b(?<separator>\s*[:=]\s*)(?<openingQuote>["']?)[^"',\s]+(?<closingQuote>["']?)/giu,
      "$<key>$<separator>$<openingQuote>[REDACTED]$<closingQuote>",
    )
    .replaceAll(
      /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)\b[^`'":=]{0,80}\b(?:is|was)\s+)(?<openingQuote>[`'"]?)[^`'"\s.,;]+(?<closingQuote>[`'"]?)/giu,
      "$<prefix>$<openingQuote>[REDACTED]$<closingQuote>",
    )
    .replaceAll(
      /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential|private key)\b[^`'"]{0,60}[`'"])[^`'"]+(?<closingQuote>[`'"])/giu,
      "$<prefix>[REDACTED]$<closingQuote>",
    )
    .replaceAll(/-----BEGIN [^-]*PRIVATE KEY-----/giu, "[REDACTED_PRIVATE_KEY_BEGIN]")
    .replaceAll(/-----END [^-]*PRIVATE KEY-----/giu, "[REDACTED_PRIVATE_KEY_END]")
    .replaceAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, "[REDACTED_EMAIL]")
    .replaceAll(/(?<homePrefix>\/home\/)[^\s`'"]+/giu, "$<homePrefix>[REDACTED_PATH]")
    .replaceAll(/(?<homePrefix>\/Users\/)[^\s`'"]+/giu, "$<homePrefix>[REDACTED_PATH]");
};

const trimLine = function trimLine(line) {
  const normalized = line.trim();

  return normalized.length <= 360 ? normalized : `${normalized.slice(0, 360)} ... [truncated]`;
};

export const redactFindingLine = (line) => trimLine(redact(line));
