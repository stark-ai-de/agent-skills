import { parseContextOptions } from "./context-options.mjs";
import { contextFiles, relativeToRepo, surfaceFor } from "./context-discovery.mjs";
import { isDirectory, readStats } from "./generated/shared/common/read-only-files.mjs";
import { formatBytes } from "./generated/shared/common/file-metadata.mjs";
import { readFrontmatter } from "./generated/shared/context/file-metadata.mjs";
import { fail } from "./generated/shared/common/backup-cli-support.mjs";
import { printJson } from "./generated/shared/common/reporting.mjs";

function usage() {
  console.log(`Usage: inventory-cursor-context.mjs [--repo PATH] [--memory-bank PATH] [--json]

List Cursor context files with size, modification metadata, and rule frontmatter.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --memory-bank PATH  Include an explicit user-maintained memory-bank file or directory.
                      May be passed more than once.
  --json              Print structured JSON instead of text.
  -h, --help          Show this help.

This script is read-only. It does not print context file contents.`);
}

function recordFor(repo, file, memoryBanks) {
  const stats = readStats(file);

  if (!stats) {
    return null;
  }

  const surface = surfaceFor(repo, file, memoryBanks);
  return {
    path: file,
    relative_path: relativeToRepo(repo, file),
    surface,
    size_bytes: stats.size,
    size: formatBytes(stats.size),
    modified_at: stats.mtime.toISOString(),
    frontmatter: file.endsWith(".mdc")
      ? readFrontmatter(file, ["alwaysApply", "description", "globs"])
      : null,
    note:
      surface === "cursor-project-rule-plain-md"
        ? "Plain Markdown under .cursor/rules lacks Cursor Project Rule metadata; consider .mdc or AGENTS.md."
        : null,
  };
}

const { format, memoryBanks, repo } = parseContextOptions(usage);

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const records = contextFiles(repo, memoryBanks)
  .map((file) => recordFor(repo, file, memoryBanks))
  .filter(Boolean);

const payload = {
  repo,
  files_count: records.length,
  files: records,
  message:
    records.length === 0
      ? "No Cursor context files found. Provide User Rules, Team Rules, or memory-bank exports if needed."
      : undefined,
};

if (format === "json") {
  printJson(payload);
} else {
  console.log(`Repo: ${repo}`);
  if (records.length === 0) {
    console.log(payload.message);
  } else {
    for (const record of records) {
      const frontmatter = record.frontmatter
        ? ` description=${JSON.stringify(record.frontmatter.description)} globs=${JSON.stringify(record.frontmatter.globs)} alwaysApply=${JSON.stringify(record.frontmatter.alwaysApply)}`
        : "";
      console.log(
        `${record.size} ${record.modified_at} ${record.surface} ${record.relative_path}${frontmatter}`,
      );
      if (record.note) console.log(`  note: ${record.note}`);
    }
  }
}
