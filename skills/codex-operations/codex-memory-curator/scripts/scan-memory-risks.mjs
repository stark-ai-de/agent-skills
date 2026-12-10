import { parseArgs } from "./scan-cli-options.mjs";
import fs from "node:fs";
import path from "node:path";
import { summarize, printJson, categoriesFor } from "./scan-reporting.mjs";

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

const collectFiles = function collectFiles(dir) {
  const visit = function visit(current) {
    let entries;

    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isFile()) {
        files.push(fullPath);
      } else if (entry.isDirectory()) {
        visit(fullPath);
      }
    }
  };

  const files = [];

  visit(dir);

  return files.toSorted();
};

const isDirectory = function isDirectory(dir) {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

const isGeneratedEvidence = function isGeneratedEvidence(file, memoriesDir) {
  const relative = path.relative(memoriesDir, file).replaceAll("\\", "/").toLowerCase();

  return (
    relative.includes("rollout_summaries/") ||
    relative.includes("sessions/") ||
    relative.includes("session")
  );
};

const { codexHome, format, includeGeneratedEvidence, maxFindings } = parseArgs();
const memoriesDir = path.join(codexHome, "memories");

if (!isDirectory(memoriesDir)) {
  const payload = {
    codex_home: codexHome,
    memories_dir: memoriesDir,
    files_considered: 0,
    files_scanned: 0,
    files_skipped: 0,
    skipped_generated_evidence_count: 0,
    max_findings: maxFindings,
    truncated: false,
    findings_count: 0,
    summary_by_category: {},
    findings: [],
    message: `No memories directory found at: ${memoriesDir}`,
  };

  if (format === "json") {
    printJson(payload);
  } else {
    console.log(payload.message);
  }

  process.exit(0);
}

const files = collectFiles(memoriesDir);
const findings = [];
let filesScanned = 0;
let filesSkipped = 0;
let skippedGeneratedEvidenceCount = 0;
let truncated = false;

for (const file of files) {
  if (!includeGeneratedEvidence && isGeneratedEvidence(file, memoriesDir)) {
    filesSkipped += 1;
    skippedGeneratedEvidenceCount += 1;
    continue;
  }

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
      id: `R-${String(findings.length + 1).padStart(3, "0")}`,
      path: file,
      relative_path: path.relative(memoriesDir, file),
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
  codex_home: codexHome,
  memories_dir: memoriesDir,
  files_considered: files.length,
  files_scanned: filesScanned,
  files_skipped: filesSkipped,
  skipped_generated_evidence_count: skippedGeneratedEvidenceCount,
  max_findings: maxFindings,
  truncated,
  findings_count: findings.length,
  summary_by_category: summarize(findings),
  findings,
};

if (format === "json") {
  printJson(payload);
} else if (findings.length === 0) {
  console.log(`No risky memory lines found under: ${memoriesDir}`);

  if (skippedGeneratedEvidenceCount > 0) {
    console.log(
      `Skipped ${skippedGeneratedEvidenceCount} generated evidence file(s). Re-run with --include-generated-evidence if needed.`,
    );
  }
} else {
  for (const finding of findings) {
    console.log(
      `${finding.id} ${finding.path}:${finding.line} [${finding.categories.join(",")}] ${finding.redacted_line}`,
    );
  }

  if (truncated) {
    console.log(
      `Output truncated at ${maxFindings} finding(s). Re-run with --max-findings N if needed.`,
    );
  }

  if (skippedGeneratedEvidenceCount > 0) {
    console.log(
      `Skipped ${skippedGeneratedEvidenceCount} generated evidence file(s). Re-run with --include-generated-evidence if needed.`,
    );
  }

  console.log(`Summary: ${JSON.stringify(payload.summary_by_category)}`);
}

process.exitCode = findings.length > 0 ? 1 : 0;
