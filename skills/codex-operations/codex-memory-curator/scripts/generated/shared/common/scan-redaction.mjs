// Match ASCII case and measure spans in UTF-16 code units, as in the original scanner.
const redactSpan = (line, pattern) => {
  const searchable = line
    .replaceAll(/[\u{10000}-\u{10FFFF}]/gu, "\uFFFD\uFFFD")
    .replaceAll(/[A-Z]/gu, (letter) => letter.toLowerCase());

  let result = line;

  for (const match of [...searchable.matchAll(pattern)].toReversed()) {
    const { prefix, openingQuote = "", closingQuote } = match.groups;
    const start = match.index + prefix.length + openingQuote.length;
    const end = match.index + match[0].length - closingQuote.length;
    result = `${result.slice(0, start)}[REDACTED]${result.slice(end)}`;
  }

  return result;
};

// Explicit ASCII case pairs keep Unicode matching compatible with standalone Node 20.
const redact = function redact(line) {
  const assignments = line
    .replaceAll(
      /(?<prefix>[hH][tT][tT][pP][sS]?:\/\/)[^/\s:@]+:[^/\s@]+@/gu,
      "$<prefix>[REDACTED]@",
    )
    .replaceAll(
      /\b(?<key>[aA][pP][iI][_-]?[kK][eE][yY]|[aA][cC][cC][eE][sS][sS][_-]?[tT][oO][kK][eE][nN]|[rR][eE][fF][rR][eE][sS][hH][_-]?[tT][oO][kK][eE][nN]|[cC][lL][iI][eE][nN][tT][_-]?[sS][eE][cC][rR][eE][tT]|[sS][eE][cC][rR][eE][tT]|[tT][oO][kK][eE][nN]|[pP][aA][sS][sS][wW][oO][rR][dD]|[pP][aA][sS][sS][wW][dD]|[cC][rR][eE][dD][eE][nN][tT][iI][aA][lL])\b(?<separator>\s*[:=]\s*)(?<openingQuote>["']?)[^"',\s]+(?<closingQuote>["']?)/gu,
      "$<key>$<separator>$<openingQuote>[REDACTED]$<closingQuote>",
    );

  const prose = redactSpan(
    assignments,
    /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)\b[^`'":=]{0,80}\b(?:is|was)\s+)(?<openingQuote>[`'"]?)[^`'"\s.,;]+(?<closingQuote>[`'"]?)/gu,
  );

  return redactSpan(
    prose,
    /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential|private key)\b[^`'"]{0,60}[`'"])[^`'"]+(?<closingQuote>[`'"])/gu,
  )
    .replaceAll(
      /-----[bB][eE][gG][iI][nN] [^-]*[pP][rR][iI][vV][aA][tT][eE] [kK][eE][yY]-----/gu,
      "[REDACTED_PRIVATE_KEY_BEGIN]",
    )
    .replaceAll(
      /-----[eE][nN][dD] [^-]*[pP][rR][iI][vV][aA][tT][eE] [kK][eE][yY]-----/gu,
      "[REDACTED_PRIVATE_KEY_END]",
    )
    .replaceAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[REDACTED_EMAIL]");
};

const trimLine = function trimLine(line) {
  const normalized = line.trim();

  if (normalized.length <= 360) {
    return normalized;
  }

  return `${normalized.slice(0, 360)} ... [truncated]`;
};

export const redactedLine = function redactedLine(line, redactPaths = false) {
  const redacted = redact(line);

  return trimLine(
    redactPaths
      ? redacted
          .replaceAll(/(?<prefix>\/[hH][oO][mM][eE]\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]")
          .replaceAll(/(?<prefix>\/[uU][sS][eE][rR][sS]\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]")
      : redacted,
  );
};
