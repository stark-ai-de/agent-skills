import fs from "node:fs";
import { collectProjectFiles, isDirectory, isFile } from "./memory-source-discovery.mjs";
import { fail, parseArgs } from "./scan-cli-options.mjs";
import {
  collectMemoryFiles,
  collectUserFiles,
  configuredAutoMemory,
  derivedMemoryCandidate,
  managedPolicyFiles,
} from "./scan-context-discovery.mjs";
import { relativeToBase, surfaceFor } from "./scan-context-surface.mjs";
import { printJson, summarize } from "./scan-reporting.mjs";
import { categoriesFor } from "./scan-risk-lines.mjs";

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
    .replaceAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[REDACTED_EMAIL]")
    .replaceAll(/(?<prefix>\/[hH][oO][mM][eE]\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]")
    .replaceAll(/(?<prefix>\/[uU][sS][eE][rR][sS]\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]");
};

const trimLine = function trimLine(line) {
  const normalized = line.trim();

  if (normalized.length <= 360) {
    return normalized;
  }

  return `${normalized.slice(0, 360)} ... [truncated]`;
};

const { claudeHome, explicitMemoryDir, format, maxFindings, repo } = parseArgs();

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const configuredMemoryDir = configuredAutoMemory(repo, claudeHome);
const derived = derivedMemoryCandidate(repo, claudeHome);

const memoryDir =
  explicitMemoryDir ?? configuredMemoryDir ?? (isDirectory(derived) ? derived : null);

const files = [
  ...new Set(
    [
      ...collectProjectFiles(repo),
      ...collectUserFiles(claudeHome),
      ...managedPolicyFiles(),
      ...collectMemoryFiles(memoryDir),
    ].filter((file) => isFile(file)),
  ),
].toSorted();

const findings = [];
let filesScanned = 0;
let truncated = false;

for (const file of files) {
  let text;

  try {
    text = fs.readFileSync(file, "utf-8");
  } catch {
    continue;
  }

  filesScanned += 1;

  const lines = text.split(/\r?\n/u);

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const categories = categoriesFor(line);

    if (categories.length === 0) {
      continue;
    }

    findings.push({
      id: `C-${String(findings.length + 1).padStart(3, "0")}`,
      path: file,
      relative_path: relativeToBase(repo, file),
      surface: surfaceFor(repo, claudeHome, memoryDir, file),
      line: index + 1,
      categories,
      redacted_line: trimLine(redact(line)),
    });

    if (findings.length >= maxFindings) {
      truncated = true;
      break;
    }
  }

  if (truncated) {
    break;
  }
}

const payload = {
  repo,
  claude_home: claudeHome,
  auto_memory_dir: memoryDir,
  files_considered: files.length,
  files_scanned: filesScanned,
  max_findings: maxFindings,
  truncated,
  findings_count: findings.length,
  summary_by_category: summarize(findings),
  findings,
};

if (format === "json") {
  printJson(payload);
} else if (findings.length === 0) {
  console.log("No Claude context risks found.");
} else {
  console.log(`Claude context risks found: ${findings.length}`);

  for (const finding of findings) {
    console.log(
      `${finding.id} ${finding.relative_path}:${finding.line} ${finding.categories.join(",")} ${finding.redacted_line}`,
    );
  }

  if (truncated) {
    console.log(`Findings truncated at ${maxFindings}.`);
  }
}

process.exitCode = findings.length > 0 ? 1 : 0;
