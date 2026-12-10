import { fail } from "./generated/shared/common/backup-cli-support.mjs";
import { scanFiles } from "./generated/shared/common/scan-files.mjs";
import { printJson, scanPayload } from "./generated/shared/common/reporting.mjs";
import { printContextRisks } from "./generated/shared/context/reporting.mjs";
import { parseContextOptions } from "./context-options.mjs";
import { contextFiles, relativeToRepo, surfaceFor } from "./context-discovery.mjs";
import { isDirectory } from "./generated/shared/common/read-only-files.mjs";

function usage() {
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
}

function addFileLevelFindings(findings, repo, file, surface) {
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
}

const { format, includeAgents, maxFindings, memoryBanks, repo } = parseContextOptions(usage, true);

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const files = contextFiles(repo, memoryBanks, includeAgents);
const scan = scanFiles(files, {
  maxFindings,
  profile: "cursor",
  describeFile: (file) => ({
    relative_path: relativeToRepo(repo, file),
    surface: surfaceFor(repo, file, memoryBanks),
  }),
  beforeFile: (findings, description) =>
    addFileLevelFindings(findings, repo, description.path, description.surface),
});
const { findings } = scan;

const payload = {
  repo,
  ...scanPayload(files, scan, maxFindings),
};

if (format === "json") {
  printJson(payload);
} else {
  printContextRisks("Cursor", scan, maxFindings);
}

process.exitCode = findings.length > 0 ? 1 : 0;
