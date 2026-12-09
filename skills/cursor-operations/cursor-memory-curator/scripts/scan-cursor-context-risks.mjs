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
import {
  usage,
  summarize,
  printJson,
  categoriesFor,
  redactFindingLine,
} from "./scan-reporting.mjs";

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
    ["--repo", ["repo", "a path"]],
    ["--memory-bank", ["memoryBanks", "a path"]],
    ["--max-findings", ["maxFindings", "a positive integer"]],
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

    const [key, expected] = option;
    const value = args[i + 1];

    if (!value) {
      fail(`${arg} requires ${expected}.`);
    }

    if (key === "memoryBanks") {
      options.memoryBanks.push(value);
    } else if (key === "maxFindings") {
      options.maxFindings = Number(/^[+-]?[0-9]+/u.exec(value.trimStart())?.[0]);

      if (!Number.isSafeInteger(options.maxFindings) || options.maxFindings < 1) {
        fail("--max-findings requires a positive integer.");
      }
    } else {
      options.repo = value;
    }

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
      redacted_line: redactFindingLine(line),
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
