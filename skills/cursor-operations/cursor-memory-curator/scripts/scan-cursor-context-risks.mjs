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
    .replaceAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[REDACTED_EMAIL]")
    .replaceAll(/(?<prefix>\/(?i:home)\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]")
    .replaceAll(/(?<prefix>\/(?i:User)[Ss]\/)[^\s`'"]+/gu, "$<prefix>[REDACTED_PATH]");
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
    repo: process.cwd(),
    memoryBanks: [],
    format: "text",
    maxFindings: DEFAULT_MAX_FINDINGS,
    includeAgents: true,
  };

  const valueOptions = new Map([
    ["--repo", ["a path", (value) => { options.repo = value; }]],
    ["--memory-bank", ["a path", (value) => options.memoryBanks.push(value)]],
    ["--max-findings", ["a positive integer", (value) => {
      const count = Number(/^[+-]?[0-9]+/u.exec(value.trimStart())?.[0]);

      if (!Number.isSafeInteger(count) || count < 1) {
        fail("--max-findings requires a positive integer.");
      }

      options.maxFindings = count;
    }]],
  ]);

  const flagOptions = new Map([
    ["--json", ["format", "json"]],
    ["--exclude-agents", ["includeAgents", false]],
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

    const [expected, setValue] = option;
    const value = args[i + 1];

    if (!value) {
      fail(`${arg} requires ${expected}.`);
    }

    setValue(value);

    i += 1;
  }

  return { ...options, repo: path.resolve(options.repo) };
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
