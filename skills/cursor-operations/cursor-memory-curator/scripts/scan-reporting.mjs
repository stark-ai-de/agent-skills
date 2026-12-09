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
      /\b(?:token|secret|password|passwd|api[_-]?key|private key|credential|client[_-]?secret|access[_-]?token|refresh[_-]?token|bearer)\b/u,
  },
  {
    category: "absolute-language",
    pattern: /\b(?:always|never|must|required|forbidden)\b/u,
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
    pattern: /\b(?:settings\.json|mcp\.json|cli-config\.json|\.cursor|\.vscode|cursor-agent)\b/u,
  },
];

export const categoriesFor = function categoriesFor(line) {
  // Preserve the original ASCII-only ignore-case matching and word boundaries.
  const asciiLine = line.replaceAll(/\P{ASCII}/gu, "\uFFFD").toLowerCase();

  return riskRules.flatMap(({ pattern, category }) => (pattern.test(asciiLine) ? [category] : []));
};
