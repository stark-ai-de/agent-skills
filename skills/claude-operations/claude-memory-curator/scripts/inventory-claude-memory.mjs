import { derivedMemoryCandidate } from "./claude-context-paths.mjs";
import fs from "node:fs";
import path from "node:path";
import { collectProjectFiles } from "./memory-source-discovery.mjs";
import { isDirectory, readStats } from "./lib/shared/common/read-only-files.mjs";
import { isFile } from "./lib/shared/context/read-only-files.mjs";
import { formatBytes } from "./lib/shared/common/file-metadata.mjs";
import { readFrontmatter } from "./lib/shared/context/file-metadata.mjs";
import { relativeToBase } from "./relative-paths.mjs";
import { printJson } from "./lib/shared/common/reporting.mjs";
import { expandHome } from "./lib/shared/common/cli-paths.mjs";
import { fail } from "./lib/shared/common/backup-cli-support.mjs";
import { parseArgs } from "./scan-cli-options.mjs";
import {
  collectMemoryFiles,
  collectUserFiles,
  managedPolicyFiles,
} from "./scan-context-discovery.mjs";
import { surfaceFor } from "./scan-context-surface.mjs";

function usage() {
  console.log(`Usage: inventory-claude-memory.mjs [--repo PATH] [--claude-home PATH] [--memory-dir PATH] [--json]

List Claude Code memory and instruction files with size, modification metadata,
rule frontmatter, and visible settings signals.

Options:
  --repo PATH         Use PATH instead of the current working directory.
  --claude-home PATH  Use PATH instead of ~/.claude.
  --memory-dir PATH   Include an explicit auto memory directory.
  --json              Print structured JSON instead of text.
  -h, --help          Show this help.

This script is read-only. It does not print context file contents.`);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function settingsSignals(file) {
  const data = readJson(file);
  if (!data || typeof data !== "object") return null;

  const mode = data.pluginConfigs?.["agents-md@builtin"]?.options?.instructionFiles;
  const knownModes = [
    "claude-md-or-agents-md",
    "claude-md-and-agents-md",
    "claude-md",
    "managed-only",
  ];
  return {
    instructionFiles: knownModes.includes(mode) ? mode : null,
    disableAllHooks: typeof data.disableAllHooks === "boolean" ? data.disableAllHooks : null,
    allowManagedHooksOnly:
      typeof data.allowManagedHooksOnly === "boolean" ? data.allowManagedHooksOnly : null,
    agentsMdPluginEnabled:
      typeof data.enabledPlugins?.["agents-md@builtin"] === "boolean"
        ? data.enabledPlugins["agents-md@builtin"]
        : null,
    autoMemoryEnabled: Object.hasOwn(data, "autoMemoryEnabled")
      ? Boolean(data.autoMemoryEnabled)
      : null,
    autoMemoryDirectory:
      typeof data.autoMemoryDirectory === "string" ? data.autoMemoryDirectory : null,
    claudeMdExcludes: Array.isArray(data.claudeMdExcludes) ? data.claudeMdExcludes.length : null,
    hooks: data.hooks && typeof data.hooks === "object" ? Object.keys(data.hooks).length : null,
    permissions:
      data.permissions && typeof data.permissions === "object"
        ? Object.keys(data.permissions).length
        : null,
  };
}

function expandConfiguredPath(value) {
  if (!value || typeof value !== "string") return null;
  return expandHome(value);
}

function visibleSettingsFiles(repo, claudeHome) {
  return [
    { path: path.join(claudeHome, "settings.json"), precedence: 1, source: "user" },
    { path: path.join(repo, ".claude", "settings.json"), precedence: 2, source: "project" },
    { path: path.join(repo, ".claude", "settings.local.json"), precedence: 3, source: "local" },
    ...managedPolicyFiles()
      .filter((file) => path.basename(file) !== "CLAUDE.md")
      .map((file) => ({ path: file, precedence: 4, source: "managed-policy" })),
  ].filter((entry) => isFile(entry.path));
}

function configuredAutoMemory(repo, claudeHome) {
  const settings = visibleSettingsFiles(repo, claudeHome)
    .map((entry) => ({ ...entry, signals: settingsSignals(entry.path) }))
    .filter((entry) => entry.signals?.autoMemoryDirectory)
    .sort((a, b) => b.precedence - a.precedence)[0];

  if (!settings) return null;

  return {
    dir: expandConfiguredPath(settings.signals.autoMemoryDirectory),
    source: settings.path,
    source_scope: settings.source,
  };
}

function recordFor(repo, claudeHome, memoryDir, file) {
  const stats = readStats(file);

  if (!stats) {
    return null;
  }

  const surface = surfaceFor(repo, claudeHome, memoryDir, file);
  return {
    path: file,
    relative_path: relativeToBase(repo, file),
    surface,
    size_bytes: stats.size,
    size: formatBytes(stats.size),
    modified_at: stats.mtime.toISOString(),
    frontmatter:
      surface === "claude-project-rule" || surface === "claude-user-rule"
        ? readFrontmatter(file, ["paths"])
        : null,
    settings:
      surface.includes("settings") || surface === "claude-managed-settings"
        ? settingsSignals(file)
        : null,
    loading: surface === "claude-agents-md-candidate" ? "unverified" : null,
    instruction_files_setting_scope: surface.includes("settings")
      ? ["claude-user-settings", "claude-managed-settings"].includes(surface)
        ? "eligible"
        : "ignored"
      : null,
    read_only: surface === "claude-managed-policy" || surface === "claude-managed-settings",
  };
}

const { claudeHome, explicitMemoryDir, format, repo } = parseArgs({
  showUsage: usage,
  allowMaxFindings: false,
});

if (!isDirectory(repo)) {
  fail(`repo path is not a directory: ${repo}`);
}

const configured = configuredAutoMemory(repo, claudeHome);
const derived = derivedMemoryCandidate(repo, claudeHome);
const memoryDir = explicitMemoryDir ?? configured?.dir ?? (isDirectory(derived) ? derived : null);

const candidateFiles = [
  ...collectProjectFiles(repo),
  ...collectUserFiles(claudeHome),
  ...managedPolicyFiles(),
  ...collectMemoryFiles(memoryDir),
].filter((file) => isFile(file));

const records = [...new Set(candidateFiles)]
  .sort()
  .map((file) => recordFor(repo, claudeHome, memoryDir, file))
  .filter(Boolean);

const payload = {
  repo,
  claude_home: claudeHome,
  auto_memory_dir: memoryDir,
  auto_memory_source: explicitMemoryDir
    ? "explicit --memory-dir"
    : configured
      ? `${configured.source_scope}: ${configured.source}`
      : isDirectory(derived)
        ? "derived candidate"
        : null,
  auto_memory_note: memoryDir
    ? null
    : "No auto memory directory found. Use /memory or pass --memory-dir when Claude Code uses a project-derived path that cannot be proven statically.",
  agents_md_note:
    "AGENTS.md candidates and observed settings do not prove effective loading. Confirm version, provider/feature flags, hook/plugin restrictions, and session evidence; preserve imports for unsupported hosts.",
  files_count: records.length,
  files: records,
  message:
    records.length === 0
      ? "No Claude context files found. Provide --claude-home, --memory-dir, or /memory evidence if needed."
      : undefined,
};

if (format === "json") {
  printJson(payload);
} else {
  console.log(`Repo: ${repo}`);
  console.log(`Claude home: ${claudeHome}`);
  console.log(payload.agents_md_note);
  if (payload.auto_memory_dir) console.log(`Auto memory: ${payload.auto_memory_dir}`);
  if (payload.auto_memory_note) console.log(payload.auto_memory_note);
  if (records.length === 0) {
    console.log(payload.message);
  } else {
    for (const record of records) {
      const frontmatter = record.frontmatter?.paths
        ? ` paths=${JSON.stringify(record.frontmatter.paths)}`
        : "";
      const settings = record.settings
        ? ` settings=${JSON.stringify(Object.fromEntries(Object.entries(record.settings).filter(([, value]) => value !== null)))}`
        : "";
      const readOnly = record.read_only ? " read-only" : "";
      console.log(
        `${record.size} ${record.modified_at} ${record.surface}${readOnly} ${record.relative_path}${frontmatter}${settings}`,
      );
    }
  }
}
