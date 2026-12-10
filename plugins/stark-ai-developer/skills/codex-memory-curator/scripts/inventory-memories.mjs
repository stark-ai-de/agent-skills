import { parseMemoryOptions } from "./memory-options.mjs";
import { walkFiles, isDirectory, readStats } from "./generated/shared/common/read-only-files.mjs";
import { formatBytes } from "./generated/shared/common/file-metadata.mjs";
import { printJson } from "./generated/shared/common/reporting.mjs";
import path from "node:path";

function usage() {
  console.log(`Usage: inventory-memories.mjs [--codex-home PATH] [--json]

List Codex memory files with size and modification metadata.

Options:
  --codex-home PATH  Use PATH instead of CODEX_HOME or ~/.codex.
  --json             Print structured JSON instead of text.
  -h, --help         Show this help.

This script is read-only. It does not print memory file contents.`);
}

function classifyKind(file, memoriesDir) {
  const relative = path.relative(memoriesDir, file).replaceAll("\\", "/").toLowerCase();
  const name = path.basename(relative);

  if (relative.includes("rollout_summaries/") || relative.includes("session")) {
    return "generated-evidence";
  }
  if (relative.includes("raw") || relative.includes("candidate") || relative.includes("recent")) {
    return "raw-input";
  }
  if (relative.includes("extensions/") || relative.includes("ad_hoc/notes/")) {
    return "update-note";
  }
  if (relative.includes("skills/")) {
    return "skill-memory";
  }
  if (name === "memory_summary.md" || name === "memory.md" || name.includes("summary")) {
    return "curated-summary";
  }
  if (relative.includes("backup")) {
    return "backup";
  }
  return "unknown";
}

const { codexHome, format } = parseMemoryOptions(usage);
const memoriesDir = path.join(codexHome, "memories");

if (!isDirectory(memoriesDir)) {
  const payload = {
    codex_home: codexHome,
    memories_dir: memoriesDir,
    files: [],
    message: `No memories directory found at: ${memoriesDir}`,
  };
  if (format === "json") {
    printJson(payload);
  } else {
    console.log(`Codex home: ${codexHome}`);
    console.log(payload.message);
  }
  process.exit(0);
}

const files = walkFiles(memoriesDir, { maxDepth: 2 });
if (files.length === 0) {
  const payload = {
    codex_home: codexHome,
    memories_dir: memoriesDir,
    files: [],
    message: `No memory files found under: ${memoriesDir}`,
  };
  if (format === "json") {
    printJson(payload);
  } else {
    console.log(`Codex home: ${codexHome}`);
    console.log(payload.message);
  }
  process.exit(0);
}

const records = [];
for (const file of files) {
  const stats = readStats(file);

  if (!stats) {
    continue;
  }

  records.push({
    path: file,
    relative_path: path.relative(memoriesDir, file),
    kind: classifyKind(file, memoriesDir),
    size_bytes: stats.size,
    size: formatBytes(stats.size),
    modified_at: stats.mtime.toISOString(),
  });
}

if (format === "json") {
  printJson({
    codex_home: codexHome,
    memories_dir: memoriesDir,
    files: records,
  });
} else {
  console.log(`Codex home: ${codexHome}`);
  for (const record of records) {
    console.log(`${record.size} ${record.modified_at} ${record.kind} ${record.path}`);
  }
}
