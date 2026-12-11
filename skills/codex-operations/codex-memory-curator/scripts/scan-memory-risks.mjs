import { scanFiles } from "./generated/shared/common/scan-files.mjs";
import { printJson, scanPayload } from "./generated/shared/common/reporting.mjs";
import { parseMemoryOptions } from "./memory-options.mjs";
import { walkFiles, isDirectory } from "./generated/shared/common/read-only-files.mjs";
import path from "node:path";

function usage() {
  console.log(`Usage: scan-memory-risks.mjs [--codex-home PATH] [--json] [--max-findings N] [--include-generated-evidence]

Scan Codex memory files for high-risk terms that deserve review.

Options:
  --codex-home PATH              Use PATH instead of CODEX_HOME or ~/.codex.
  --json                         Print structured JSON instead of text.
  --max-findings N               Limit returned findings; default is 100.
  --include-generated-evidence   Also scan rollout/session evidence files.
  -h, --help                     Show this help.

This script is read-only. Output is redacted by default and never includes
the raw matching memory line.

Exit codes:
  0  scan completed and no risky lines were found, or no memories directory exists
  1  scan completed and one or more risky lines were found
  2  usage or input error`);
}

function isGeneratedEvidence(file, memoriesDir) {
  const relative = path.relative(memoriesDir, file).replaceAll("\\", "/").toLowerCase();
  return (
    relative.includes("rollout_summaries/") ||
    relative.includes("sessions/") ||
    relative.includes("session")
  );
}

const { codexHome, format, includeGeneratedEvidence, maxFindings } = parseMemoryOptions(
  usage,
  true,
);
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

const files = walkFiles(memoriesDir);
const scan = scanFiles(files, {
  maxFindings,
  profile: "codex",
  describeFile: (file) => ({ relative_path: path.relative(memoriesDir, file) }),
  shouldSkip: (file) => !includeGeneratedEvidence && isGeneratedEvidence(file, memoriesDir),
});
const { findings, truncated } = scan;
const skippedGeneratedEvidenceCount = scan.filesSkipped;

const payload = {
  codex_home: codexHome,
  memories_dir: memoriesDir,
  ...scanPayload(files, scan, maxFindings),
  files_skipped: scan.filesSkipped,
  skipped_generated_evidence_count: skippedGeneratedEvidenceCount,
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
