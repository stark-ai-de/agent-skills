import {
  collectAgentsFiles,
  collectMemoryBankFiles,
  collectProjectRuleFiles,
  isDirectory,
  isFile,
} from "./context-discovery.mjs";
import {
  classifySurface,
  formatBytes,
  parseFrontmatter,
  relativeToRepo,
} from "./inventory-file-metadata.mjs";
import fs from "node:fs";
import path from "node:path";

const usage = function usage() {
  console.log(`Usage: inventory-cursor-context.mjs [--repo PATH] [--memory-bank PATH] [--json]

List Cursor context files with size, modification metadata, and rule frontmatter.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --memory-bank PATH  Include an explicit user-maintained memory-bank file or directory.
                      May be passed more than once.
  --json              Print structured JSON instead of text.
  -h, --help          Show this help.

This script is read-only. It does not print context file contents.`);
};

const fail = function fail(message) {
  console.error(`Error: ${message}`);
  process.exit(2);
};

const parseArgs = function parseArgs() {
  let repo = process.cwd();
  const memoryBanks = [];
  let format = "text";
  const args = process.argv.slice(2);

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];

    if (["-h", "--help"].includes(arg)) {
      usage();
      process.exit(0);
    }

    if (["--repo", "--memory-bank"].includes(arg)) {
      const value = args[i + 1];

      if (!value) {
        fail(`${arg} requires a path.`);
      }

      if (arg === "--repo") {
        repo = value;
      } else {
        memoryBanks.push(value);
      }

      i += 1;
      continue;
    }

    if (arg === "--json") {
      format = "json";
      continue;
    }

    fail(`unknown argument: ${arg}`);
  }

  return {
    format,
    memoryBanks,
    repo: path.resolve(repo),
  };
};

const recordFor = function recordFor(repo, file, sourceKind = "repo") {
  let stats;

  try {
    stats = fs.statSync(file);
  } catch {
    return null;
  }

  const surface = classifySurface(repo, file, sourceKind);

  return {
    path: file,
    relative_path: relativeToRepo(repo, file),
    surface,
    size_bytes: stats.size,
    size: formatBytes(stats.size),
    modified_at: stats.mtime.toISOString(),
    frontmatter: file.endsWith(".mdc") ? parseFrontmatter(file) : null,
    note:
      surface === "cursor-project-rule-plain-md"
        ? "Plain Markdown under .cursor/rules lacks Cursor Project Rule metadata; consider .mdc or AGENTS.md."
        : null,
  };
};

const printJson = function printJson(payload) {
  console.log(JSON.stringify(payload, null, 2));
};

const { format, memoryBanks, repo } = parseArgs();

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const candidateFiles = [
  ...collectProjectRuleFiles(repo),
  path.join(repo, ".cursorrules"),
  ...collectAgentsFiles(repo),
].filter((file) => isFile(file));

for (const memoryBank of memoryBanks) {
  candidateFiles.push(...collectMemoryBankFiles(memoryBank));
}

const records = [...new Set(candidateFiles)]
  .toSorted()
  .values()
  .map((file) =>
    recordFor(
      repo,
      file,
      memoryBanks.some((item) => file.startsWith(path.resolve(item))) ? "memory-bank" : "repo",
    ),
  )
  .filter(Boolean)
  .toArray();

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
  }

  for (const record of records) {
    const frontmatter = record.frontmatter
      ? ` description=${JSON.stringify(record.frontmatter.description)} globs=${JSON.stringify(record.frontmatter.globs)} alwaysApply=${JSON.stringify(record.frontmatter.alwaysApply)}`
      : "";

    console.log(
      `${record.size} ${record.modified_at} ${record.surface} ${record.relative_path}${frontmatter}`,
    );

    if (record.note) {
      console.log(`  note: ${record.note}`);
    }
  }
}
