import { parseArgs, fail } from "./scan-cli-options.mjs";
import { classifySurface, relativeToRepo } from "./inventory-file-metadata.mjs";
import {
  collectAgentsFiles,
  collectMemoryBankFiles,
  collectProjectRuleFiles,
  isDirectory,
  isFile,
} from "./context-discovery.mjs";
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

const addFileLevelFindings = function addFileLevelFindings(findings, repo, file, surface) {
  if (surface === "legacy-cursorrules") {
    findings.push({
      id: `C-${String(findings.length + 1).padStart(3, "0")}`,
      path: file,
      relative_path: relativeToRepo(repo, file),
      surface,
      line: 1,
      categories: ["legacy"],
      redacted_line:
        "Legacy .cursorrules file exists; review for migration to .cursor/rules/*.mdc or AGENTS.md.",
    });
  }

  if (surface === "cursor-project-rule-plain-md") {
    findings.push({
      id: `C-${String(findings.length + 1).padStart(3, "0")}`,
      path: file,
      relative_path: relativeToRepo(repo, file),
      surface,
      line: 1,
      categories: ["ignored"],
      redacted_line:
        "Plain Markdown under .cursor/rules lacks Cursor Project Rule metadata; review for .mdc conversion or AGENTS.md relocation.",
    });
  }
};

const { format, includeAgents, maxFindings, memoryBanks, repo } = parseArgs();

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const candidateFiles = [
  ...collectProjectRuleFiles(repo),
  path.join(repo, ".cursorrules"),
  ...(includeAgents ? collectAgentsFiles(repo) : []),
].filter((file) => isFile(file));

for (const memoryBank of memoryBanks) {
  candidateFiles.push(...collectMemoryBankFiles(memoryBank));
}

const files = [...new Set(candidateFiles)].toSorted();
const findings = [];
let filesScanned = 0;
let truncated = false;

for (const file of files) {
  const sourceKind = memoryBanks.some((item) => file.startsWith(path.resolve(item)))
    ? "memory-bank"
    : "repo";

  const surface = classifySurface(repo, file, sourceKind);
  addFileLevelFindings(findings, repo, file, surface);

  if (findings.length >= maxFindings) {
    truncated = true;
    break;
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
      id: `C-${String(findings.length + 1).padStart(3, "0")}`,
      path: file,
      relative_path: relativeToRepo(repo, file),
      surface,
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
  console.log("No Cursor context risks found.");
} else {
  console.log(`Cursor context risks found: ${findings.length}`);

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
