import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { usage, summarize, printJson, categoriesFor } from "./scan-reporting.mjs";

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

const redact = function redact(line) {
  const assignments = line
    .replaceAll(/(?<prefix>[hH][tT][tT][pP][sS]?:\/\/)[^/\s:@]+:[^/\s@]+@/gu, "$<prefix>[REDACTED]@")
    .replaceAll(
      /\b(?<key>(?i:api[_-]?(?-i:[kK])ey|acce(?-i:[sS])(?-i:[sS])[_-]?to(?-i:[kK])en|refre(?-i:[sS])h[_-]?to(?-i:[kK])en|client[_-]?(?-i:[sS])ecret|(?-i:[sS])ecret|to(?-i:[kK])en|pa(?-i:[sS])(?-i:[sS])word|pa(?-i:[sS])(?-i:[sS])wd|credential))\b(?<separator>\s*[:=]\s*)(?<openingQuote>["']?)[^"',\s]+(?<closingQuote>["']?)/gu,
      "$<key>$<separator>$<openingQuote>[REDACTED]$<closingQuote>",
    )
;

  const prose = redactSpan(assignments, /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential)\b[^`'":=]{0,80}\b(?:is|was)\s+)(?<openingQuote>[`'"]?)[^`'"\s.,;]+(?<closingQuote>[`'"]?)/gu);

  return redactSpan(prose, /(?<prefix>\b(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|secret|token|password|passwd|credential|private key)\b[^`'"]{0,60}[`'"])[^`'"]+(?<closingQuote>[`'"])/gu)
    .replaceAll(/(?i:-----BEGIN [^-]*PRIVATE )[Kk](?i:EY-----)/gu, "[REDACTED_PRIVATE_KEY_BEGIN]")
    .replaceAll(/(?i:-----END [^-]*PRIVATE )[Kk](?i:EY-----)/gu, "[REDACTED_PRIVATE_KEY_END]")
    .replaceAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[REDACTED_EMAIL]");
};

const trimLine = function trimLine(line) {
  const normalized = line.trim();

  if (normalized.length <= 360) {
    return normalized;
  }

  return `${normalized.slice(0, 360)} ... [truncated]`;
};

const fail = function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const DEFAULT_MAX_FINDINGS = 100;

const parseArgs = function parseArgs() {
  const options = {
    codexHome: process.env.CODEX_HOME || path.join(os.homedir(), ".codex"),
    format: "text",
    includeGeneratedEvidence: false,
    maxFindings: DEFAULT_MAX_FINDINGS,
  };

  const valueOptions = new Map([
    ["--codex-home", ["codexHome", "a path"]],
    ["--max-findings", ["maxFindings", "a positive integer"]],
  ]);

  const flagOptions = new Map([
    ["--json", ["format", "json"]],
    ["--include-generated-evidence", ["includeGeneratedEvidence", true]],
  ]);

  const args = process.argv.slice(2);

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];

    if (arg === "-h" || arg === "--help") {
      usage();
      process.exit(0);
    }

    const flag = flagOptions.get(arg);

    if (flag) {
      const [key, value] = flag;
      options[key] = value;
      continue;
    }

    const option = valueOptions.get(arg);

    if (!option) {
      fail(`unknown argument: ${arg}`);
    }

    const [key, expected] = option;
    const value = args[i + 1];

    if (!value) {
      fail(`${arg} requires ${expected}.`);
    }

    options[key] =
      key === "maxFindings" ? Number(/^[+-]?[0-9]+/u.exec(value.trimStart())?.[0]) : value;

    if (
      key === "maxFindings" &&
      (!Number.isSafeInteger(options.maxFindings) || options.maxFindings < 1)
    ) {
      fail("--max-findings requires a positive integer.");
    }

    i += 1;
  }

  return options;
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
