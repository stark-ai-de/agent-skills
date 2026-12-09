export const usage = function usage() {
  console.log(`Usage: scan-cursor-context-risks.mjs [--repo PATH] [--memory-bank PATH] [--json] [--max-findings N] [--exclude-agents]

Scan Cursor context files for high-risk lines that deserve review.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --memory-bank PATH  Include an explicit user-maintained memory-bank file or directory.
                      May be passed more than once.
  --json              Print structured JSON instead of text.
  --max-findings N    Limit returned findings; default is 100.
  --exclude-agents    Do not scan AGENTS.md files.
  -h, --help          Show this help.

This script is read-only. Output is redacted by default and never includes
the raw matching context line.

Exit codes:
  0  scan completed and no risky lines were found, or no context files exist
  1  scan completed and one or more risky lines were found
  2  usage or input error`);
};

export const summarize = function summarize(findings) {
  const counts = {};

  for (const finding of findings) {
    for (const category of finding.categories) {
      counts[category] = (counts[category] ?? 0) + 1;
    }
  }

  return counts;
};

export const printJson = function printJson(payload) {
  console.log(JSON.stringify(payload, null, 2));
};

const riskRules = [
  {
    category: "sensitive",
    pattern:
      /(?-i:\b)(?:token|secret|password|passwd|api[_-]?key|private key|credential|client[_-]?secret|access[_-]?token|refresh[_-]?token|bearer)(?-i:\b)/iu,
  },
  {
    category: "absolute-language",
    pattern: /\b(?:always|never|must|required|forbidden)\b/iu,
  },
  {
    category: "temporary",
    pattern: /\b(?:branch|temporary|one-off|todo|debug|old branch|migration branch|workaround)\b/iu,
  },
  {
    category: "repo-specific",
    pattern:
      /\b(?:apps[\\/]|packages[\\/]|pnpm|npm run|yarn|bun|turbo|workspace|repo|repository|pr #|issue #)\b/iu,
  },
  {
    category: "local-environment",
    pattern: /\b(?:localhost|127\.0\.0\.1|\/home\/|\/users\/|[a-z]:\\|wsl|\.env)\b/iu,
  },
  {
    category: "config",
    pattern: /\b(?:settings\.json|mcp\.json|cli-config\.json|\.cursor|\.vscode|cursor-agent)\b/iu,
  },
];

export const categoriesFor = function categoriesFor(line) {
  return riskRules.flatMap(({ pattern, category }) => (pattern.test(line) ? [category] : []));
};

export const redactFindingLine = function redactFindingLine(line) {
  const normalized = line
    .replaceAll(/(?<scheme>https?:\/\/)[^/\s:@]+:[^/\s@]+@/giu, "$<scheme>[REDACTED]@")
    .replaceAll(
      /(?-i:\b)(?<key>api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)(?-i:\b)(?<separator>\s*[:=]\s*)(?<openingQuote>["']?)[^"',\s]+(?<closingQuote>["']?)/giu,
      "$<key>$<separator>$<openingQuote>[REDACTED]$<closingQuote>",
    )
    .replaceAll(
      /(?<prefix>(?-i:\b)(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)(?-i:\b)[^`'":=]{0,80}(?-i:\b)(?:is|was)\s+)(?<openingQuote>[`'"]?)[^`'"\s.,;]+(?<closingQuote>[`'"]?)/giu,
      "$<prefix>$<openingQuote>[REDACTED]$<closingQuote>",
    )
    .replaceAll(
      /(?<prefix>(?-i:\b)(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential|private key)(?-i:\b)[^`'"]{0,60}[`'"])[^`'"]+(?<closingQuote>[`'"])/giu,
      "$<prefix>[REDACTED]$<closingQuote>",
    )
    .replaceAll(/-----BEGIN [^-]*PRIVATE KEY-----/giu, "[REDACTED_PRIVATE_KEY_BEGIN]")
    .replaceAll(/-----END [^-]*PRIVATE KEY-----/giu, "[REDACTED_PRIVATE_KEY_END]")
    .replaceAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, "[REDACTED_EMAIL]")
    .replaceAll(/(?<homePrefix>\/home\/)[^\s`'"]+/giu, "$<homePrefix>[REDACTED_PATH]")
    .replaceAll(/(?<homePrefix>\/Users\/)[^\s`'"]+/giu, "$<homePrefix>[REDACTED_PATH]")
    .trim();

  return normalized.length <= 360 ? normalized : `${normalized.slice(0, 360)} ... [truncated]`;
};
