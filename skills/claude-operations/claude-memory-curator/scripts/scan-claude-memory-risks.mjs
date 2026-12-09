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
import { categoriesFor, redactFindingLine } from "./scan-risk-lines.mjs";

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
