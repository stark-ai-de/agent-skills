import { derivedMemoryCandidate } from "./claude-context-paths.mjs";
import { fail } from "./lib/shared/common/backup-cli-support.mjs";
import { scanFiles } from "./lib/shared/common/scan-files.mjs";
import { printJson, scanPayload } from "./lib/shared/common/reporting.mjs";
import { printContextRisks } from "./lib/shared/context/reporting.mjs";
import { collectProjectFiles } from "./memory-source-discovery.mjs";
import { isDirectory } from "./lib/shared/common/read-only-files.mjs";
import { isFile } from "./lib/shared/context/read-only-files.mjs";
import { parseArgs } from "./scan-cli-options.mjs";
import {
  collectMemoryFiles,
  collectUserFiles,
  configuredAutoMemory,
  managedPolicyFiles,
} from "./scan-context-discovery.mjs";
import { surfaceFor } from "./scan-context-surface.mjs";
import { relativeToBase } from "./relative-paths.mjs";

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

const scan = scanFiles(files, {
  maxFindings,
  profile: "claude",
  describeFile: (file) => ({
    relative_path: relativeToBase(repo, file),
    surface: surfaceFor(repo, claudeHome, memoryDir, file),
  }),
});
const { findings } = scan;

const payload = {
  repo,
  claude_home: claudeHome,
  auto_memory_dir: memoryDir,
  ...scanPayload(files, scan, maxFindings),
};

if (format === "json") {
  printJson(payload);
} else {
  printContextRisks("Claude", scan, maxFindings);
}

process.exitCode = findings.length > 0 ? 1 : 0;
